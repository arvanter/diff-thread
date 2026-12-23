import { describe, expect, it } from 'vitest';
import {
  findEntryPoints,
  findFacts,
  orderStories,
  type FindFactsOptions,
} from '../src/pipeline/index.js';
import {
  ChangeKind,
  FactKind,
  MechanicalReason,
  WIDELY_USED_THRESHOLD,
  type Fact,
  type MechanicalChange,
} from '../src/types/index.js';
import { nameOf, reversedEdges, storyGraph, type StoryGraphSpec } from './helpers/story-graph.js';

const signatureChanged = (name: string): { name: string; changes: readonly ChangeKind[] } => ({
  name,
  changes: [ChangeKind.signatureChanged],
});

function setAside(filePath: string, reason: MechanicalReason): MechanicalChange {
  return { repoId: 'repo', filePath, reason };
}

function optionsOf(
  spec: StoryGraphSpec,
  mechanicalChanges: MechanicalChange[] = [],
): FindFactsOptions {
  const { changes, graph } = storyGraph(spec);
  const stories = orderStories({
    entryPoints: findEntryPoints({ changes, graph }),
    changes,
    graph,
  });

  return { changes, graph, stories, mechanicalChanges };
}

function describeFact(fact: Fact): string {
  switch (fact.kind) {
    case FactKind.callersNotUpdated:
    case FactKind.gap:
      return `${fact.kind} ${nameOf(fact.symbol)}`;
    case FactKind.widelyUsed:
      return `${fact.kind} ${nameOf(fact.symbol)} ${String(fact.users)}`;
    case FactKind.circularDependency:
      return `${fact.kind} ${nameOf(fact.from)} -> ${nameOf(fact.to)}: ${fact.path.map(nameOf).join(' ')}`;
  }
}

function factsOf(spec: StoryGraphSpec, mechanicalChanges: MechanicalChange[] = []): string[] {
  return findFacts(optionsOf(spec, mechanicalChanges)).map(describeFact);
}

describe('findFacts: callers not updated', () => {
  it('is given to a changed signature with a direct caller that did not change', () => {
    expect(factsOf({ changed: [signatureChanged('price')], edges: ['checkout -> price'] })).toEqual(
      ['callers-not-updated price'],
    );
  });

  it('is not given when every direct caller changed', () => {
    expect(
      factsOf({ changed: [signatureChanged('price'), 'checkout'], edges: ['checkout -> price'] }),
    ).toEqual([]);
  });

  it('is not given for a caller one step further away', () => {
    expect(
      factsOf({
        changed: [signatureChanged('price'), 'checkout'],
        edges: ['checkout -> price', 'submit -> checkout'],
      }),
    ).toEqual([]);
  });

  it('is not given when only the body changed', () => {
    expect(factsOf({ changed: ['price'], edges: ['checkout -> price'] })).toEqual([]);
  });

  it('counts a caller hidden behind five callers in a file set aside', () => {
    const generated = [setAside('src/api.ts', MechanicalReason.generated)];
    const edges = ['a', 'b', 'c', 'd', 'e'].map((name) => `src/api.ts#${name} -> price`);
    const spec = { changed: [signatureChanged('price')], edges };

    expect(factsOf({ ...spec, hiddenCallers: ['checkout -> price'] }, generated)).toEqual([
      'callers-not-updated price',
      'widely-used price 6',
    ]);
    expect(factsOf({ ...spec, hiddenCallers: ['src/api.ts#f -> price'] }, generated)).toEqual([
      'widely-used price 6',
    ]);
  });

  it.each([MechanicalReason.generated, MechanicalReason.config])(
    'does not count a caller in a changed file set aside as %s',
    (reason) => {
      const spec = { changed: [signatureChanged('price')], edges: ['src/api.ts#route -> price'] };

      expect(factsOf(spec, [setAside('src/api.ts', reason)])).toEqual([]);
      expect(factsOf(spec, [setAside('src/other.ts', reason)])).toEqual([
        'callers-not-updated price',
      ]);
    },
  );

  it('is given when one more caller sits outside the files set aside', () => {
    expect(
      factsOf(
        {
          changed: [signatureChanged('price')],
          edges: ['src/api.ts#route -> price', 'checkout -> price'],
        },
        [setAside('src/api.ts', MechanicalReason.generated)],
      ),
    ).toEqual(['callers-not-updated price']);
  });

  it.each([
    MechanicalReason.renameOrMove,
    MechanicalReason.formattingOnly,
    MechanicalReason.outsideDeclarations,
  ])('counts an unchanged caller in a file listed as %s', (reason) => {
    expect(
      factsOf({ changed: [signatureChanged('price')], edges: ['src/api.ts#route -> price'] }, [
        setAside('src/api.ts', reason),
      ]),
    ).toEqual(['callers-not-updated price']);
  });

  it('compares files within one repo', () => {
    const spec = { changed: [signatureChanged('price')], edges: ['src/api.ts#route -> price'] };
    const elsewhere = { ...setAside('src/api.ts', MechanicalReason.generated), repoId: 'other' };

    expect(factsOf(spec, [elsewhere])).toEqual(['callers-not-updated price']);
  });
});

describe('findFacts: circular dependency', () => {
  it('gives the closing link and the full path, starting and ending where the circle closes', () => {
    expect(factsOf({ changed: ['orders'], edges: ['orders -> stock', 'stock -> orders'] })).toEqual(
      ['circular-dependency stock -> orders: orders stock orders'],
    );
  });

  it('closes at the changed symbol the stories show first', () => {
    expect(factsOf({ changed: ['z', 'a'], edges: ['z -> a', 'a -> z reference'] })).toEqual([
      'circular-dependency a -> z: z a z',
    ]);
  });

  it('goes by the order of the stories, not by where the symbols are declared', () => {
    expect(factsOf({ changed: ['x', 'w', 'y'], edges: ['w -> y', 'y -> x', 'x -> y'] })).toEqual([
      'circular-dependency x -> y: y x y',
    ]);
  });

  it('gives, of two equally short paths, the one through the symbol declared first', () => {
    const edges = ['a -> x', 'a -> y', 'x -> z', 'y -> z', 'z -> a'];

    expect(factsOf({ changed: ['a'], edges, unchangedLines: { y: 2, x: 3 } })).toEqual([
      'circular-dependency z -> a: a y z a',
    ]);
    expect(factsOf({ changed: ['a', 'y', 'x'], edges })).toEqual([
      'circular-dependency z -> a: a y z a',
    ]);
    expect(factsOf({ changed: ['a'], edges })).toEqual(['circular-dependency z -> a: a x z a']);
  });

  it('compares declarations by file before line', () => {
    expect(
      factsOf({
        changed: ['a'],
        edges: [
          'a -> src/b.ts#x',
          'a -> src/a.ts#y',
          'src/b.ts#x -> z',
          'src/a.ts#y -> z',
          'z -> a',
        ],
        unchangedLines: { 'src/a.ts#y': 9 },
      }),
    ).toEqual(['circular-dependency z -> a: a src/a.ts#y z a']);
  });

  it('goes by name for two unchanged symbols declared on one line', () => {
    expect(
      factsOf({ changed: ['a'], edges: ['a -> y', 'a -> x', 'y -> z', 'x -> z', 'z -> a'] }),
    ).toEqual(['circular-dependency z -> a: a x z a']);
  });

  it('puts an unchanged symbol before a changed one further along the same line', () => {
    expect(
      factsOf({
        changed: [
          { name: 'a', line: 1 },
          { name: 'x', line: 5, column: 4 },
        ],
        edges: ['a -> x', 'a -> y', 'x -> z', 'y -> z', 'z -> a'],
        unchangedLines: { y: 5 },
      }),
    ).toEqual(['circular-dependency z -> a: a y z a']);
  });

  it('is found through a symbol that has a story of its own', () => {
    expect(
      factsOf({
        changed: ['e1', 'e2', 'e3', 's', 't'],
        edges: ['e1 -> s', 'e2 -> s', 'e3 -> s', 's -> t', 't -> s'],
      }),
    ).toEqual(['circular-dependency t -> s: s t s', 'widely-used s 4']);
  });

  it('needs every link to be a call or a reference', () => {
    expect(factsOf({ changed: ['a', 'b'], edges: ['a -> b', 'b -> a type-usage'] })).toEqual([]);
  });

  it('needs every link to be in the new code', () => {
    expect(factsOf({ changed: ['a', 'b'], edges: ['a -> b @2:2', 'b -> a @3:2 base'] })).toEqual(
      [],
    );
    expect(
      factsOf({
        changed: ['a', 'b', { name: 'r', changes: [ChangeKind.removed] }],
        edges: ['a -> b @2:2', 'b -> r @3:2 base', 'r -> a @4:2 base'],
      }),
    ).toEqual([]);
  });

  it('is not given to a circle that no changed symbol is in', () => {
    expect(
      factsOf({ changed: ['a'], edges: ['a -> ping', 'ping -> pong', 'pong -> ping'] }),
    ).toEqual([]);
  });
});

describe('findFacts: gap', () => {
  it('is given once to a changed symbol that starts unresolved edges', () => {
    expect(
      factsOf({ changed: ['a', 'b'], edges: ['a -> b'], gaps: ['b ? one()', 'b ? two()'] }),
    ).toEqual(['gap b']);
  });
});

describe('findFacts: widely used', () => {
  it('is given from three distinct users up, with their number', () => {
    const usedBy = (count: number): string[] =>
      Array.from({ length: count }, (_, index) => `user${String(index)} -> price`);

    expect(factsOf({ changed: ['price'], edges: usedBy(WIDELY_USED_THRESHOLD - 1) })).toEqual([]);
    expect(factsOf({ changed: ['price'], edges: usedBy(WIDELY_USED_THRESHOLD) })).toEqual([
      'widely-used price 3',
    ]);
  });

  it('counts a user once, whatever it uses the symbol as', () => {
    expect(
      factsOf({
        changed: ['Box'],
        edges: ['a -> Box', 'a -> Box type-usage', 'b -> Box reference', 'c -> Box type-usage'],
      }),
    ).toEqual(['widely-used Box 3']);
    expect(
      factsOf({ changed: ['Box'], edges: ['a -> Box', 'a -> Box type-usage', 'b -> Box'] }),
    ).toEqual([]);
  });

  it('counts the users the cap hides, and those that changed', () => {
    expect(
      factsOf({
        changed: ['price', 'checkout'],
        edges: ['checkout -> price', 'a -> price'],
        hiddenCallers: ['b -> price', 'c -> price'],
      }),
    ).toEqual(['widely-used price 4']);
  });

  it('does not count a user that only the old code had', () => {
    expect(
      factsOf({ changed: ['price', 'c'], edges: ['a -> price', 'b -> price', 'c -> price base'] }),
    ).toEqual([]);
  });

  it('counts the users a removed symbol had in the old code', () => {
    expect(
      factsOf({
        changed: [{ name: 'price', changes: [ChangeKind.removed] }],
        edges: ['a -> price base', 'b -> price base', 'c -> price base'],
      }),
    ).toEqual(['widely-used price 3']);
  });

  it('does not count a styles file that several classes share', () => {
    expect(
      factsOf({
        changed: ['Card'],
        edges: ['a -> Card', 'b -> Card', 'src/card.css#<styles> -> Card reference no-use'],
      }),
    ).toEqual([]);
  });

  it('is never given to an unchanged symbol', () => {
    expect(
      factsOf({ changed: ['a', 'b', 'c'], edges: ['a -> log', 'b -> log', 'c -> log'] }),
    ).toEqual([]);
  });
});

describe('findFacts: a symbol removed and added again', () => {
  it('has each fact once, about its new code', () => {
    expect(
      factsOf({
        changed: [{ name: 'price', changes: [ChangeKind.removed, ChangeKind.added] }],
        edges: ['a -> price', 'price -> a', 'b -> price', 'c -> price', 'd -> price base'],
        gaps: ['price ? one()'],
      }),
    ).toEqual([
      'circular-dependency a -> price: price a price',
      'gap price',
      'widely-used price 3',
    ]);
  });
});

describe('findFacts: order', () => {
  const signature = [ChangeKind.signatureChanged];
  const spec: StoryGraphSpec = {
    changed: [
      { name: 'z', changes: signature },
      { name: 'm', changes: signature },
      { name: 'a', changes: signature },
    ],
    edges: ['z -> x', 'x -> z', 'z -> y', 'y -> z', 'w -> z', 'm -> n', 'n -> m', 'w -> a'],
    gaps: ['z ? one()', 'a ? two()'],
    unchangedLines: { x: 2 },
  };
  const sorted = [
    'callers-not-updated a',
    'callers-not-updated m',
    'callers-not-updated z',
    'circular-dependency n -> m: m n m',
    'circular-dependency x -> z: z x z',
    'circular-dependency y -> z: z y z',
    'gap a',
    'gap z',
    'widely-used z 3',
  ];

  it('sorts by kind, then symbol, then the start of the closing link', () => {
    expect(factsOf(spec)).toEqual(sorted);
  });

  it('sorts circles by the symbol they close at before the start of the closing link', () => {
    expect(
      factsOf({ changed: ['a', 'b'], edges: ['a -> z', 'z -> a', 'b -> c', 'c -> b'] }),
    ).toEqual(['circular-dependency z -> a: a z a', 'circular-dependency c -> b: b c b']);
  });

  it('does not follow the order of the graph’s lists', () => {
    const options = optionsOf(spec);
    const reversed = {
      ...options,
      changes: [...options.changes].reverse(),
      graph: reversedEdges(options.graph),
      mechanicalChanges: [...options.mechanicalChanges].reverse(),
    };

    expect(findFacts(reversed)).toEqual(findFacts(options));
  });

  it('gives the same bytes when every list it reads comes the other way round', () => {
    const options = optionsOf(
      {
        changed: [signatureChanged('a'), signatureChanged('m'), signatureChanged('z')],
        edges: [
          ...['a -> y', 'a -> x', 'y -> b', 'x -> b', 'b -> a'],
          ...['gen/api.ts#send -> m', 'gen/config.ts#load -> m'],
          ...['m -> z', 'n -> z type-usage'],
        ],
        hiddenCallers: ['p -> z', 'q -> z', 'p -> m'],
        gaps: ['z ? one()', 'a ? two()'],
      },
      [
        setAside('gen/api.ts', MechanicalReason.generated),
        setAside('gen/config.ts', MechanicalReason.config),
      ],
    );
    const facts = findFacts(options);
    const reversed = findFacts({
      changes: [...options.changes].reverse(),
      graph: reversedEdges(options.graph),
      stories: options.stories,
      mechanicalChanges: [...options.mechanicalChanges].reverse(),
    });

    expect(facts.map(describeFact)).toEqual([
      'callers-not-updated a',
      'callers-not-updated m',
      'callers-not-updated z',
      'circular-dependency b -> a: a x b a',
      'gap a',
      'gap z',
      'widely-used m 3',
      'widely-used z 4',
    ]);
    expect(JSON.stringify(reversed)).toBe(JSON.stringify(facts));
  });
});

describe('findFacts: promises of the stages before it', () => {
  it('throws when a changed symbol is in no story', () => {
    expect(() =>
      findFacts({ ...optionsOf({ changed: ['a', 'b'], edges: ['a -> b'] }), stories: [] }),
    ).toThrow('findFacts: repo:src/main.ts#a changed but no story shows it in full (pipeline bug)');
  });

  it('throws when a circle runs through a symbol that is neither changed nor in the context', () => {
    const options = optionsOf({ changed: ['a'], edges: ['a -> b', 'b -> a'] });
    const graph = { ...options.graph, context: { ...options.graph.context, symbols: [] } };

    expect(() => findFacts({ ...options, graph })).toThrow(
      'findFacts: repo:src/main.ts#b is linked in the new code but is neither changed nor in the context (pipeline bug)',
    );
  });
});
