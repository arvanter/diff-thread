import { describe, expect, it } from 'vitest';
import { findEntryPoints, orderStories, type ChangeGraph } from '../src/pipeline/index.js';
import {
  ChangeKind,
  EdgeKind,
  StoryStepType,
  UnresolvedReason,
  symbolIdToKey,
  type Story,
  type SymbolChange,
  type SymbolId,
} from '../src/types/index.js';
import {
  describeStories,
  nameOf,
  reversedEdges,
  storyGraph,
  symbolOf,
  type StoryGraphSpec,
} from './helpers/story-graph.js';

function run(changes: SymbolChange[], graph: ChangeGraph): Story[] {
  return orderStories({ entryPoints: findEntryPoints({ changes, graph }), changes, graph });
}

function storiesOf(spec: StoryGraphSpec): string[][] {
  const { changes, graph } = storyGraph(spec);

  return describeStories(run(changes, graph));
}

describe('orderStories: reading order', () => {
  it('orders a step’s children by call position in the caller, one level deeper', () => {
    expect(storiesOf({ changed: ['a', 'b', 'c'], edges: ['a -> c @5:2', 'a -> b @3:2'] })).toEqual([
      ['a', '  b', '  c'],
    ]);
  });

  it('puts children positioned only on base after those positioned on head', () => {
    expect(
      storiesOf({ changed: ['a', 'k', 'r'], edges: ['a -> k @4:2', 'a -> r @2:2 base'] }),
    ).toEqual([['a', '  k', '  r']]);
  });

  it('puts unpositioned children last, in declaration order', () => {
    expect(
      storiesOf({ changed: ['a', 'p', 't2', 't1'], edges: ['a -> t1', 'a -> t2', 'a -> p @9:0'] }),
    ).toEqual([['a', '  p', '  t2', '  t1']]);
  });
});

describe('orderStories: cycles and diamonds', () => {
  it('stops a cycle at the edge back into the story', () => {
    expect(storiesOf({ changed: ['x', 'y'], edges: ['x -> y', 'y -> x'] })).toEqual([['x', '  y']]);
  });

  it('shows a diamond’s shared symbol once, under the first branch', () => {
    expect(
      storiesOf({
        changed: ['a', 'b', 'c', 'd'],
        edges: ['a -> b @2:2', 'a -> c @3:2', 'b -> d @12:2', 'c -> d @22:2'],
      }),
    ).toEqual([['a', '  b', '    d', '  c']]);
  });
});

describe('orderStories: shared symbols', () => {
  it('shows a symbol two stories reach in full in the first and as a reference in the second', () => {
    expect(storiesOf({ changed: ['e1', 'e2', 's'], edges: ['e1 -> s', 'e2 -> s'] })).toEqual([
      ['e1', '  s'],
      ['e2', '  -> s [0]'],
    ]);
  });

  it('gives a symbol three stories reach its own story, first', () => {
    expect(
      storiesOf({ changed: ['e1', 'e2', 'e3', 's'], edges: ['e1 -> s', 'e2 -> s', 'e3 -> s'] }),
    ).toEqual([['s'], ['e1', '  -> s [0]'], ['e2', '  -> s [0]'], ['e3', '  -> s [0]']]);
  });

  it('keeps a helper behind a shared wrapper inside the wrapper’s own story', () => {
    const handlers = Array.from({ length: 24 }, (_, index) => `h${String(index + 10)}`);
    const stories = storiesOf({
      changed: [...handlers, 'w', 'helper'],
      edges: [...handlers.map((handler) => `${handler} -> w`), 'w -> helper'],
    });

    expect(stories[0]).toEqual(['w', '  helper']);
    expect(stories.slice(1)).toEqual(handlers.map((handler) => [handler, '  -> w [0]']));
  });

  it('gives no own story to a symbol reached three times within one story', () => {
    expect(
      storiesOf({
        changed: ['e1', 'a', 'b', 'c', 'w'],
        edges: ['e1 -> a @2:0', 'e1 -> b @3:0', 'e1 -> c @4:0', 'a -> w', 'b -> w', 'c -> w'],
      }),
    ).toEqual([['e1', '  a', '    w', '  b', '  c']]);
  });

  it('refers from one own story to a later one', () => {
    const entries = ['e1', 'e2', 'e3'];

    expect(
      storiesOf({
        changed: ['h1', 'h2', ...entries],
        edges: [
          'h1 -> h2',
          ...entries.flatMap((entry) => [`${entry} -> h1 @1:0`, `${entry} -> h2 @2:0`]),
        ],
      }),
    ).toEqual([
      ['h1', '  -> h2 [1]'],
      ['h2'],
      ...entries.map((entry) => [entry, '  -> h1 [0]', '  -> h2 [1]']),
    ]);
  });
});

describe('orderStories: via and steps', () => {
  it('names the unchanged code between a step and its parent, never as a step of its own', () => {
    expect(
      storiesOf({
        changed: ['a', 'e2', 'c'],
        edges: ['a -> b', 'b -> c', 'e2 -> b2', 'b2 -> c'],
      }),
    ).toEqual([
      ['a', '  c (via b)'],
      ['e2', '  -> c [0] (via b2)'],
    ]);
  });

  it('shows a symbol with a removed and an added change as two consecutive full steps', () => {
    expect(
      storiesOf({
        changed: ['e', { name: 's', changes: [ChangeKind.removed, ChangeKind.added] }],
        edges: ['e -> s'],
      }),
    ).toEqual([['e', '  s', '  s']]);
  });

  it('gives each step its own via and edge lists, so changing one leaves the others alone', () => {
    const { changes, graph } = storyGraph({
      changed: ['e', { name: 's', changes: [ChangeKind.removed, ChangeKind.added] }],
      edges: ['e -> b', 'b -> s', 's -> t'],
    });
    const [, removed, added] = run(changes, graph)[0]?.steps ?? [];

    if (removed?.type !== StoryStepType.full || added?.type !== StoryStepType.full) {
      throw new Error('expected two full steps for s');
    }

    expect(removed.via).toEqual(added.via);
    expect(removed.via).not.toBe(added.via);
    expect(removed.step.incoming).not.toBe(added.step.incoming);
    expect(removed.step.outgoing).not.toBe(added.step.outgoing);
  });

  it('gives a full step its incoming and outgoing edges, unresolved included, and its types', () => {
    const { changes, graph } = storyGraph({
      changed: ['a', 'b'],
      edges: ['a -> b', 'u -> b', 'b -> v'],
    });
    const gap = {
      resolved: false as const,
      from: symbolOf('b'),
      toHint: 'run(...)',
      kind: EdgeKind.call,
      reason: UnresolvedReason.callbackParameter,
    };
    const withGap = { ...graph, edges: [...graph.edges, gap] };
    const typed = {
      ...withGap,
      typeInfo: withGap.typeInfo.map((info) =>
        nameOf(info.symbol) === 'b'
          ? { ...info, inputTypes: ['Order'], hasChangedTypes: true }
          : info,
      ),
    };
    const step = run(changes, typed)[0]?.steps[1];

    expect(step?.type === StoryStepType.full ? step.step : undefined).toEqual({
      symbolChange: changes[1],
      incoming: [graph.edges[0], graph.edges[1]],
      outgoing: [graph.edges[2], gap],
      inputTypes: ['Order'],
      outputTypes: [],
      hasChangedTypes: true,
    });
  });

  it('throws when the type info does not line up with the changes', () => {
    const { changes, graph } = storyGraph({ changed: ['a', 'b'] });

    expect(() => run(changes, { ...graph, typeInfo: [...graph.typeInfo].reverse() })).toThrow(
      /type info/,
    );
  });

  it('throws when an entry point is missing and its change lands in no story', () => {
    const { changes, graph } = storyGraph({ changed: ['a', 'b'] });

    expect(() => orderStories({ entryPoints: [symbolOf('a')], changes, graph })).toThrow(
      /src\/main\.ts#b is not in any story/,
    );
  });

  it('throws when an entry point is not a changed symbol', () => {
    const { changes, graph } = storyGraph({ changed: ['a'] });

    expect(() =>
      orderStories({ entryPoints: [symbolOf('a'), symbolOf('ghost')], changes, graph }),
    ).toThrow(/entry point repo:src\/main\.ts#ghost is not a changed symbol/);
  });

  it('throws when an entry point is given twice', () => {
    const { changes, graph } = storyGraph({ changed: ['a'] });

    expect(() =>
      orderStories({ entryPoints: [symbolOf('a'), symbolOf('a')], changes, graph }),
    ).toThrow(/entry point repo:src\/main\.ts#a is given twice/);
  });
});

function nextRandom(seed: number): () => number {
  let state = seed;

  return () => {
    state = (state + 0x6d2b79f5) | 0;

    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);

    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function generatedSpec(seed: number): StoryGraphSpec {
  const random = nextRandom(seed);
  const pick = (count: number): number => Math.floor(random() * count);
  const names = Array.from({ length: 2 + pick(9) }, (_, index) => `n${String(index)}`);
  const changed = names.filter(() => random() < 0.7);
  const edges = Array.from({ length: pick(names.length * 2) }, () => {
    const position = random() < 0.7 ? ` @${String(1 + pick(5))}:${String(pick(3))}` : '';

    return `${names[pick(names.length)] ?? 'n0'} -> ${names[pick(names.length)] ?? 'n0'}${position}`;
  });

  const onePerPair = new Map(edges.map((edge) => [edge.split(' @')[0], edge]));

  return { changed, edges: [...onePerPair.values()] };
}

function hubs(count: number): StoryGraphSpec {
  const entries = Array.from({ length: count }, (_, index) => `e${String(index)}`);

  return {
    changed: [...entries, 'hub', 'inner', 'hub2'],
    edges: [
      ...entries.map((entry) => `${entry} -> hub`),
      'hub -> inner',
      'inner -> hub2',
      'e0 -> hub2',
      'e1 -> hub2',
    ],
  };
}

const SHAPES: Record<string, StoryGraphSpec> = {
  chain: { changed: ['a', 'b', 'c'], edges: ['a -> b', 'b -> c'] },
  diamond: { changed: ['a', 'b', 'c', 'd'], edges: ['a -> b', 'a -> c', 'b -> d', 'c -> d'] },
  'nested cycles': {
    changed: ['a', 'b', 'c', 'd'],
    edges: ['a -> b', 'b -> a', 'b -> c', 'c -> d', 'd -> c', 'd -> b'],
  },
  disconnected: { changed: ['a', 'b', 'c'], edges: ['a -> u', 'u -> v'] },
  'self-edge': { changed: ['a'], edges: ['a -> a'] },
  'hub chains': hubs(5),
  'own story in a cycle with its callee': {
    changed: ['e1', 'e2', 'e3', 's', 't'],
    edges: ['e1 -> s', 'e2 -> s', 'e3 -> s', 's -> t', 't -> s'],
  },
};

function conservationProblems(
  changes: readonly SymbolChange[],
  stories: readonly Story[],
): string[] {
  const fullCounts = new Map<string, number>();
  const problems: string[] = [];
  const isShownIn = (storyIndex: number, symbol: SymbolId): boolean =>
    stories[storyIndex]?.steps.some(
      (other) =>
        other.type === StoryStepType.full &&
        symbolIdToKey(other.step.symbolChange.symbol) === symbolIdToKey(symbol),
    ) === true;

  for (const step of stories.flatMap((story) => story.steps)) {
    if (step.type === StoryStepType.full) {
      const key = symbolIdToKey(step.step.symbolChange.symbol);

      fullCounts.set(key, (fullCounts.get(key) ?? 0) + 1);
    } else if (!isShownIn(step.renderedInStoryIndex, step.symbol)) {
      problems.push(`${nameOf(step.symbol)} refers to a story not showing it`);
    }
  }

  for (const change of changes) {
    const key = symbolIdToKey(change.symbol);
    const expected = changes.filter((other) => symbolIdToKey(other.symbol) === key).length;

    if (fullCounts.get(key) !== expected) {
      problems.push(`${nameOf(change.symbol)} is full ${String(fullCounts.get(key) ?? 0)} times`);
    }
  }

  return problems;
}

function checkConservation(spec: StoryGraphSpec): void {
  const { changes, graph } = storyGraph(spec);
  const stories = run(changes, graph);

  expect(conservationProblems(changes, stories)).toEqual([]);
  expect(run(changes, graph)).toEqual(stories);
  expect(run(changes, reversedEdges(graph))).toEqual(stories);
}

describe('orderStories: every change is a full step exactly once', () => {
  it.each(Object.entries(SHAPES))('%s', (_, spec) => {
    checkConservation(spec);
  });

  it('holds on a fixed-seed sweep of generated graphs', () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      checkConservation(generatedSpec(seed));
    }
  });
});
