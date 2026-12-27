import {
  EdgeKind,
  FactKind,
  FrontierReason,
  MechanicalReason,
  type ContextSymbol,
  type EdgeUses,
  type SymbolId,
  type Walkthrough,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { cardNotes } from '../../src/model/card-notes.js';
import { codeLinks } from '../../src/model/code-links.js';
import { codeRefs, type CodeRef } from '../../src/model/code-refs.js';
import { connectionsOf, type Connection } from '../../src/model/connections.js';
import { factGroups } from '../../src/model/facts.js';
import type { FileGroup, GroupFile } from '../../src/model/file-groups.js';
import { followedCode } from '../../src/model/followed-code.js';
import { gapGroups } from '../../src/model/gaps.js';
import type { GroupLink } from '../../src/model/group-links.js';
import { PickedKind, codePaths, type CodePath, type Picked } from '../../src/model/paths.js';
import { reviewOf, type Review } from '../../src/model/review.js';
import { storiesOf, type ReviewStory } from '../../src/model/stories.js';
import { storyTrees } from '../../src/model/story-tree.js';
import {
  added,
  call,
  fullStep,
  missing,
  modified,
  packageOf,
  removed,
  sharedStep,
  story,
  symbolAt,
  unchanged,
  useAt,
  walkthroughOf,
} from '../helpers/review-package.js';
import { linksBetween } from '../helpers/linked.js';
import { linkedFiles } from '../helpers/linked-files.js';
import { codeAt, linked as linkedAt } from '../helpers/made-up-change.js';
import { found } from '../helpers/found.js';

const nameAt = (name: string): SymbolId => symbolAt(`src/${name}.ts`, name);

const [main, page, pay, send, money] = ['main', 'page', 'pay', 'send', 'money'].map(nameAt) as [
  SymbolId,
  SymbolId,
  SymbolId,
  SymbolId,
  SymbolId,
];
const [log, clock] = ['log', 'clock'].map(nameAt) as [SymbolId, SymbolId];

const linked = linksBetween(nameAt);

interface Paths {
  refTo: (symbol: SymbolId, isOldCode?: boolean) => CodeRef;
  stories: ReviewStory[];
  connections: Connection[];
  pathOf: (picked: Picked) => CodePath;
  pathOfCode: (symbol: SymbolId) => CodePath;
  pathOfLink: (from: SymbolId, to: SymbolId) => CodePath;
}

function pathsIn(parts: Partial<Walkthrough>): Paths {
  const walkthrough = walkthroughOf(parts);
  const stories = storiesOf(walkthrough.stories);
  const refTo = codeRefs(stories, walkthrough);
  const notesOf = cardNotes({
    facts: factGroups(walkthrough, stories),
    gaps: gapGroups(walkthrough, stories),
    frontier: walkthrough.context.frontier,
  });
  const connections = connectionsOf(codeLinks(walkthrough, stories));
  const pathOf = codePaths({
    connections,
    trees: storyTrees(walkthrough, stories, notesOf),
    notesOf,
    isFollowed: followedCode(walkthrough),
  });

  return {
    refTo: (symbol, isOldCode = false) => refTo(symbol, { isOldCode }),
    stories,
    connections,
    pathOf,
    pathOfCode: (symbol) => pathOf({ kind: PickedKind.code, code: refTo(symbol) }),
    pathOfLink: (from, to) => pathOf({ kind: PickedKind.link, from: refTo(from), to: refTo(to) }),
  };
}

const nameOf = ({ symbol }: CodeRef): string => symbol.qualifiedName;
const namesOf = ({ codes }: CodePath): string[] => codes.map(nameOf).sort();
const linksOf = ({ links }: CodePath): string[] =>
  links.map(({ from, to, isOldUse }) => `${nameOf(from)} ${isOldUse ? '-' : '>'} ${nameOf(to)}`);

const FIVE = [
  story(
    modified(main),
    ...[page, pay, send, money].map((symbol, index) => fullStep(modified(symbol), index + 1)),
  ),
];
const AROUND = {
  symbols: [
    unchanged(log, 3),
    unchanged(clock, 9),
    ...['zone', 'leaf', 'caller'].map((name) => unchanged(nameAt(name), 1)),
  ],
  edges: [],
  frontier: [],
};

describe('the path of a piece', () => {
  it('is all that leads to it and all it leads to, and not what goes around it', () => {
    const { pathOfCode } = pathsIn({
      stories: FIVE,
      edgeUses: linked(
        'main > page',
        'page > pay',
        'pay > send',
        'send > money',
        'main > money',
        'page > send',
      ),
    });

    expect(namesOf(pathOfCode(pay))).toEqual(['main', 'money', 'page', 'pay', 'send']);
    expect(linksOf(pathOfCode(pay))).toEqual([
      'main > page',
      'page > pay',
      'pay > send',
      'send > money',
    ]);
    expect(namesOf(pathOfCode(money))).toEqual(['main', 'money', 'page', 'pay', 'send']);
    expect(linksOf(pathOfCode(money))).toHaveLength(6);
    expect(linksOf(pathOfCode(main))).toHaveLength(6);
  });

  it('leaves out the code that neither leads to it nor is led to', () => {
    const { pathOfCode } = pathsIn({
      stories: FIVE,
      edgeUses: linked('main > page', 'main > pay', 'send > pay', 'send > money'),
    });

    expect(namesOf(pathOfCode(page))).toEqual(['main', 'page']);
    expect(namesOf(pathOfCode(pay))).toEqual(['main', 'pay', 'send']);
  });

  it('goes through unchanged code, and ends at the last changed piece', () => {
    const { pathOfCode } = pathsIn({
      stories: FIVE,
      context: AROUND,
      edgeUses: linked(
        'page > log',
        'log > pay',
        'pay > clock',
        'clock > zone',
        'zone > send',
        'clock > leaf',
        'caller > page',
      ),
    });

    expect(namesOf(pathOfCode(pay))).toEqual(['clock', 'log', 'page', 'pay', 'send', 'zone']);
    expect(linksOf(pathOfCode(pay))).toEqual([
      'page > log',
      'log > pay',
      'pay > clock',
      'clock > zone',
      'zone > send',
    ]);
  });

  it('also ends at changed code that no story shows, because its file is set aside', () => {
    const setAside = ['client', 'config'].map(nameAt);
    const { pathOfCode, pathOfLink } = pathsIn({
      stories: FIVE,
      context: {
        ...AROUND,
        symbols: [...AROUND.symbols, ...setAside.map((symbol) => unchanged(symbol, 4))],
      },
      mechanicalChanges: setAside.map(({ repoId, filePath }) => ({
        repoId,
        filePath,
        reason: MechanicalReason.generated,
      })),
      edgeUses: linked('client > pay', 'pay > log', 'log > config', 'config > send'),
    });

    expect(linksOf(pathOfCode(pay))).toEqual([
      'client > pay',
      'pay > log',
      'log > config',
      'config > send',
    ]);
    expect(linksOf(pathOfLink(pay, log))).toEqual(['pay > log', 'log > config']);
  });

  it('holds unchanged code that is picked itself, also at the end of a path', () => {
    const { pathOfCode } = pathsIn({
      stories: FIVE,
      context: AROUND,
      edgeUses: linked('main > pay', 'pay > log', 'log > leaf'),
    });

    expect(linksOf(pathOfCode(log))).toEqual(['main > pay', 'pay > log']);
    expect(namesOf(pathOfCode(clock))).toEqual(['clock']);
  });

  it('ends in a circle, and holds a piece that uses itself without that link', () => {
    const { pathOfCode } = pathsIn({
      stories: FIVE,
      edgeUses: linked('main > pay', 'pay > send', 'send > pay', 'pay > pay', 'send > money'),
    });

    expect(namesOf(pathOfCode(pay))).toEqual(['main', 'money', 'pay', 'send']);
    expect(linksOf(pathOfCode(pay))).toEqual([
      'main > pay',
      'pay > send',
      'send > pay',
      'send > money',
    ]);
  });

  it('goes on in other stories', () => {
    const { pathOfCode } = pathsIn({
      stories: [
        story(modified(main), sharedStep(pay, 1)),
        story(modified(page), fullStep(modified(pay), 1), fullStep(modified(send), 2)),
      ],
      edgeUses: linked('main > pay', 'page > pay', 'pay > send'),
    });

    expect(namesOf(pathOfCode(main))).toEqual(['main', 'pay', 'send']);
    expect(namesOf(pathOfCode(send))).toEqual(['main', 'page', 'pay', 'send']);
  });

  it('has each link once, as an old use when only the old code had it', () => {
    const { pathOfCode } = pathsIn({
      stories: FIVE,
      edgeUses: linked('main > pay', 'main - pay', 'pay - send', 'pay - send'),
    });

    expect(linksOf(pathOfCode(pay))).toEqual(['main > pay', 'pay - send']);
  });

  it('is another one for the old code of a name that was removed and added again', () => {
    const { pathOf, refTo } = pathsIn({
      stories: [story(modified(main), fullStep(added(pay), 1), fullStep(removed(pay), 1))],
      context: AROUND,
      edgeUses: linked('main > pay', 'main - pay'),
    });
    const removedPay = refTo(pay, true);
    const path = pathOf({ kind: PickedKind.code, code: removedPay });

    expect(linksOf(path)).toEqual(['main - pay']);
    expect(path.links[0]?.to.piece).toBe(removedPay.piece);
  });
});

describe('the path of a story', () => {
  it('is its pieces and all they lead to in other stories, and not what leads to it', () => {
    const { pathOf, stories } = pathsIn({
      stories: [
        story(modified(main), sharedStep(page, 1)),
        story(modified(page), fullStep(modified(pay), 1), sharedStep(money, 2)),
        story(modified(money), fullStep(modified(send), 1)),
      ],
      context: AROUND,
      edgeUses: linked('main > page', 'page > log', 'log > pay', 'page > money', 'money > send'),
    });

    const pathOfStory = (index: number): CodePath => {
      const found = stories[index];

      if (found === undefined) {
        throw new Error('There is no such story.');
      }

      return pathOf({ kind: PickedKind.story, story: found });
    };

    expect(linksOf(pathOfStory(1))).toEqual([
      'page > log',
      'log > pay',
      'page > money',
      'money > send',
    ]);
    expect(namesOf(pathOfStory(1))).toEqual(['log', 'money', 'page', 'pay', 'send']);
    expect(namesOf(pathOfStory(2))).toEqual(['money', 'send']);
  });

  it('is all its cards and what they lead to, also when it starts at a shared file', () => {
    const styles = symbolAt('src/shared.css', '<styles>');
    const { pathOf, stories } = pathsIn({
      stories: [
        story(
          modified(styles),
          { ...fullStep(modified(page), 1), via: [log] },
          { ...sharedStep(pay, 1), via: [log] },
        ),
        story(modified(pay), fullStep(modified(send), 1), fullStep(modified(money))),
      ],
      context: AROUND,
      edgeUses: [
        { edge: call(styles, log), uses: [] },
        ...linked('log > page', 'log > pay', 'log > money', 'pay > send', 'main > log'),
      ],
    });
    const [first] = stories;

    expect(first && linksOf(pathOf({ kind: PickedKind.story, story: first }))).toEqual([
      'log > <styles>',
      'log > page',
      'log > pay',
      'log > money',
      'pay > send',
    ]);
  });

  it('holds a piece without a link', () => {
    const { pathOf, stories } = pathsIn({ stories: FIVE });
    const [first] = stories;

    expect(first && namesOf(pathOf({ kind: PickedKind.story, story: first }))).toHaveLength(5);
  });
});

describe('the path of a link', () => {
  it('is its two ends when both changed', () => {
    const { pathOfLink } = pathsIn({
      stories: FIVE,
      edgeUses: linked('main > page', 'page > pay', 'pay > send', 'page > send'),
    });

    expect(linksOf(pathOfLink(page, pay))).toEqual(['page > pay']);
    expect(namesOf(pathOfLink(page, pay))).toEqual(['page', 'pay']);
  });

  it('goes on through unchanged code to the nearest changed pieces, on each side', () => {
    const { pathOfLink } = pathsIn({
      stories: FIVE,
      context: AROUND,
      edgeUses: linked(
        'main > page',
        'page > log',
        'pay > log',
        'log > clock',
        'log > leaf',
        'clock > send',
        'clock > money',
        'send > money',
      ),
    });

    expect(linksOf(pathOfLink(page, log))).toEqual([
      'page > log',
      'log > clock',
      'clock > send',
      'clock > money',
    ]);
    expect(linksOf(pathOfLink(log, clock))).toEqual([
      'page > log',
      'pay > log',
      'log > clock',
      'clock > send',
      'clock > money',
    ]);
  });

  it('is there for a link that leads to nothing changed', () => {
    const { pathOfLink } = pathsIn({
      stories: FIVE,
      context: AROUND,
      edgeUses: linked('pay > log', 'log > leaf'),
    });

    expect(linksOf(pathOfLink(pay, log))).toEqual(['pay > log']);
  });
});

describe('the path of a circle', () => {
  it('is each piece of it and the links from one to the next', () => {
    const { pathOf, refTo } = pathsIn({
      stories: FIVE,
      context: AROUND,
      facts: [
        { kind: FactKind.circularDependency, from: log, to: page, path: [page, pay, log, page] },
      ],
      edgeUses: linked(
        'main > page',
        'page > pay',
        'pay > page',
        'pay > log',
        'log > page',
        'page > log',
        'pay > send',
      ),
    });
    const circle = [page, pay, log, page].map((symbol) => refTo(symbol));
    const path = pathOf({ kind: PickedKind.circle, circle });

    expect(linksOf(path)).toEqual(['page > pay', 'pay > log', 'log > page']);
    expect(namesOf(path)).toEqual(['log', 'page', 'pay']);
  });
});

/** Only its distance says in which direction the analysis went on from unchanged code. */
const loaded = (symbol: SymbolId, distances: Partial<ContextSymbol>): ContextSymbol => ({
  symbol,
  line: 1,
  affectedBySignatureChange: false,
  ...distances,
});

const typeUse = (from: SymbolId, to: SymbolId): EdgeUses => ({
  edge: { ...call(from, to), kind: EdgeKind.typeUsage },
  uses: [useAt(2)],
});

describe('a path at code from which the analysis didn’t go on', () => {
  const [order, line] = ['order', 'line'].map(nameAt) as [SymbolId, SymbolId];
  const stopsOf = ({ withStop }: CodePath): string[] => withStop.map(nameOf);

  it('may go on there when the code is only used as a type, on the way down and up', () => {
    const { pathOfCode } = pathsIn({
      stories: FIVE,
      context: {
        ...AROUND,
        symbols: [loaded(order, { outgoingDistance: 1 }), loaded(line, { incomingDistance: 1 })],
      },
      edgeUses: [typeUse(pay, order), typeUse(line, money)],
    });

    expect(stopsOf(pathOfCode(pay))).toEqual(['order']);
    expect(stopsOf(pathOfCode(money))).toEqual(['line']);
    expect(stopsOf(pathOfCode(send))).toEqual([]);
  });

  it('is what decides at the first distance, whatever leads there later', () => {
    const around = { outgoingDistance: 1 };
    const pathWith = (...edgeUses: EdgeUses[]): CodePath =>
      pathsIn({
        stories: FIVE,
        context: {
          ...AROUND,
          symbols: [
            loaded(order, around),
            loaded(log, around),
            loaded(line, { outgoingDistance: 2 }),
          ],
        },
        edgeUses,
      }).pathOfCode(pay);

    expect(stopsOf(pathWith(typeUse(pay, order), ...linked('pay > log', 'log > order')))).toEqual([
      'order',
    ]);
    expect(stopsOf(pathWith(typeUse(pay, order), ...linked('main > order')))).toEqual([]);
    expect(stopsOf(pathWith(...linked('pay > log', 'log > line')))).toEqual([]);
    expect(stopsOf(pathWith(typeUse(pay, order), ...linked('order > line')))).toEqual([
      'order',
      'line',
    ]);
  });

  it('may go on from unchanged code that was only loaded from the other side', () => {
    const { pathOfCode, pathOfLink } = pathsIn({
      stories: FIVE,
      context: {
        ...AROUND,
        symbols: [loaded(log, { incomingDistance: 1 }), loaded(clock, { outgoingDistance: 1 })],
      },
      edgeUses: linked('log > pay', 'pay > clock'),
    });

    expect(stopsOf(pathOfCode(pay))).toEqual([]);
    expect(stopsOf(pathOfCode(log))).toEqual(['log']);
    expect(stopsOf(pathOfCode(clock))).toEqual(['clock']);
    expect(stopsOf(pathOfLink(log, pay))).toEqual([]);
  });
});

describe('where a path may go on', () => {
  const parts = {
    stories: FIVE,
    context: {
      ...AROUND,
      frontier: [
        { symbol: main, reasons: [FrontierReason.callerCap], line: 1, hiddenCallers: 4 },
        { symbol: send, reasons: [FrontierReason.callerCap], line: 1, hiddenCallers: 2 },
        { symbol: log, reasons: [FrontierReason.depthLimit], line: 3 },
        { symbol: clock, reasons: [FrontierReason.depthLimit], line: 9 },
      ],
    },
    edgeUses: [
      ...linked('log > main', 'main > pay', 'pay > send', 'pay > clock'),
      missing(main, 'above()'),
      missing(pay, 'here()'),
      missing(send, 'below()'),
      missing(money, 'elsewhere()'),
    ],
  };

  it('is at the gaps of the code it goes down from', () => {
    const path = pathsIn(parts).pathOfCode(pay);

    expect(path.withGap.map(nameOf)).toEqual(['pay', 'send']);
  });

  it('is where loading stopped: at the users of code it goes up to, and at unchanged code', () => {
    const path = pathsIn(parts).pathOfCode(pay);

    expect(path.withStop.map(nameOf)).toEqual(['main', 'log', 'clock']);
  });

  it('is only below a story, only at the unchanged end of a link, and nowhere on a circle', () => {
    const { pathOf, pathOfLink, refTo, stories } = pathsIn(parts);
    const [first] = stories;
    const ofStory = first && pathOf({ kind: PickedKind.story, story: first });
    const ofCircle = pathOf({ kind: PickedKind.circle, circle: [refTo(pay), refTo(pay)] });

    expect(ofStory?.withGap.map(nameOf)).toEqual(['main', 'pay', 'send', 'money']);
    expect(ofStory?.withStop.map(nameOf)).toEqual(['clock']);
    expect([pathOfLink(main, pay), ofCircle].map(({ withGap }) => withGap)).toEqual([[], []]);
    expect([pathOfLink(main, pay), ofCircle].map(({ withStop }) => withStop)).toEqual([[], []]);
    expect(pathOfLink(pay, clock).withStop.map(nameOf)).toEqual(['clock']);
  });
});

describe('the path of the links between two folders', () => {
  it('is those links and the code at their ends, and goes no further', () => {
    const { pathOf, connections } = pathsIn({
      stories: FIVE,
      edgeUses: [
        ...linked('main > page', 'page > pay', 'main - pay', 'pay > send'),
        missing(page, 'here()'),
      ],
    });
    const links = connections.filter(({ to }) => nameOf(to) === 'pay');
    const path = pathOf({ kind: PickedKind.folders, from: 'src/a', to: 'src/b', links });

    expect(namesOf(path)).toEqual(['main', 'page', 'pay']);
    expect(linksOf(path)).toEqual(['page > pay', 'main - pay']);
    expect([path.withGap, path.withStop]).toEqual([[], []]);
  });
});

describe('the path of a box and of a file', () => {
  const change = linkedFiles(
    ['a', 'b', 'c', 'd', 'e'],
    'a/a1 > b/b1',
    'a/a1 > b/b2',
    'a/a2 > b/b1',
    'a/a2 > b/b2',
    'c/c1 > b/b1',
    'b/b2 > d/d1',
    'c/c2 > e/e1',
  );
  const { walkthrough } = change;
  const { groupedFiles, pathOf } = reviewOf({
    ...change,
    walkthrough: {
      ...walkthrough,
      edgeUses: [...walkthrough.edgeUses, missing(codeAt('a/a2'), 'here()')],
      context: {
        ...walkthrough.context,
        frontier: [
          {
            symbol: codeAt('b/b1'),
            reasons: [FrontierReason.callerCap],
            line: 1,
            hiddenCallers: 2,
          },
        ],
      },
    },
  });
  const group: FileGroup = found(groupedFiles.groups.find(({ files }) => files.length === 2));
  const file: GroupFile = found(group.files.find(({ path }) => path === 'src/a.ts'));

  it('is that of all pieces in the box, with their gaps and stops', () => {
    const path = pathOf({ kind: PickedKind.group, group });

    expect(namesOf(path)).toEqual(['a1', 'a2', 'b1', 'b2', 'c1', 'c2', 'd1', 'd2']);
    expect(path.withGap.map(nameOf)).toEqual(['a2']);
    expect(path.withStop.map(nameOf)).toEqual(['b1']);
  });

  it('is that of all pieces in the file, and not of the other files in its box', () => {
    const path = pathOf({ kind: PickedKind.file, file });

    expect(namesOf(path)).toEqual(['a1', 'a2', 'b1', 'b2', 'd1', 'd2']);
    expect(path.withGap.map(nameOf)).toEqual(['a2']);
    expect(path.withStop).toEqual([]);
  });
});

describe('the path of the links between two boxes', () => {
  const lineIn = ({ groupedFiles }: Review): GroupLink => found(groupedFiles.links[0]);

  const review = reviewOf(
    linkedFiles(
      ['a', 'b'],
      'a/a1 > b/b1',
      'a/a2 > x/x',
      'x/x > y/y',
      'y/y > b/b2',
      'x/x > z/z',
      'b/b1 > a/a2',
    ),
  );
  const line = lineIn(review);

  it('is those links with the code at their ends, one through other code on its whole way', () => {
    const path = review.pathOf({ kind: PickedKind.groups, line });

    expect(linksOf(path).sort()).toEqual(['a1 > b1', 'a2 > x', 'b1 > a2', 'x > y', 'y > b2']);
    expect(namesOf(path)).toEqual(['a1', 'a2', 'b1', 'b2', 'x', 'y']);
    expect([path.withGap, path.withStop]).toEqual([[], []]);
  });

  it('is only the one that is meant', () => {
    const pathOfOnly = (link: GroupLink['toFirst'][number] | undefined): string[] =>
      linksOf(review.pathOf({ kind: PickedKind.groups, line, only: found(link) })).sort();

    expect(line.toSecond.map(({ isThrough }) => isThrough)).toEqual([false, true]);
    expect(pathOfOnly(line.toSecond[0])).toEqual(['a1 > b1']);
    expect(pathOfOnly(line.toSecond[1])).toEqual(['a2 > x', 'x > y', 'y > b2']);
    expect(pathOfOnly(line.toFirst[0])).toEqual(['b1 > a2']);
  });

  it('leaves out the way through other code beside a direct link', () => {
    const both = reviewOf(linkedFiles(['a', 'b'], 'a/a1 > x/x', 'x/x > b/b1', 'a/a1 > b/b1'));

    expect(linksOf(both.pathOf({ kind: PickedKind.groups, line: lineIn(both) }))).toEqual([
      'a1 > b1',
    ]);
  });

  it('has the way through other code too when the direct link is only in the old code', () => {
    const moved = reviewOf(linkedFiles(['a', 'b'], 'a/a1 - b/b1', 'a/a1 > x/x', 'x/x > b/b1'));
    const [only] = lineIn(moved).toSecond;

    expect(only).toMatchObject({ isThrough: false, isOldUse: false });

    for (const picked of [{}, { only: found(only) }]) {
      const path = moved.pathOf({ kind: PickedKind.groups, line: lineIn(moved), ...picked });

      expect(linksOf(path).sort()).toEqual(['a1 - b1', 'a1 > x', 'x > b1']);
    }
  });

  it('goes on from unchanged code at an end of the one that is meant, and only then', () => {
    const goingOn = reviewOf(
      packageOf({
        stories: [
          story(
            modified(codeAt('a/a1')),
            fullStep(modified(codeAt('a/a2')), 1),
            fullStep(modified(codeAt('b/b1')), 1),
            { ...fullStep(modified(codeAt('b/b2')), 1), via: [codeAt('b/log')] },
          ),
        ],
        edgeUses: linkedAt(
          'a/a1 > a/a2',
          'a/a2 > a/a1',
          'b/b1 > b/b2',
          'b/b2 > b/b1',
          'b/log > b/b2',
          'a/a1 > b/b1',
          'a/a1 > b/log',
        ),
        context: { symbols: [unchanged(codeAt('b/log'), 3)], edges: [], frontier: [] },
      }),
    );
    const between = lineIn(goingOn);
    const toLog = found(
      [...between.toSecond, ...between.toFirst].find(
        ({ to }) => to.node.code.symbol.qualifiedName === 'log',
      ),
    );

    expect(linksOf(goingOn.pathOf({ kind: PickedKind.groups, line: between })).sort()).toEqual([
      'a1 > b1',
      'a1 > log',
    ]);
    expect(
      linksOf(goingOn.pathOf({ kind: PickedKind.groups, line: between, only: toLog })).sort(),
    ).toEqual(['a1 > log', 'log > b2']);
  });

  it('doesn’t go on past a card on the way', () => {
    const past = reviewOf(
      linkedFiles(['a', 'b'], 'a/a1 > x/x', 'x/x > b/b1', 'x/x > a/a2', 'b/b1 > y/y', 'y/y > b/b2'),
    );
    const [only] = lineIn(past).toSecond;

    expect(
      linksOf(past.pathOf({ kind: PickedKind.groups, line: lineIn(past), only: found(only) })),
    ).toEqual(['a1 > x', 'x > b1']);
  });
});
