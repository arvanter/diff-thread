import {
  ChangeKind,
  FactKind,
  Side,
  UnresolvedReason,
  type EdgeUse,
  type Fact,
  type SymbolId,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { factGroups, storyWarnings, type FactGroup } from '../../src/model/facts.js';
import { storiesOf } from '../../src/model/stories.js';
import {
  added,
  fullStep,
  gap,
  modified,
  removed,
  story,
  symbolAt,
  unchanged,
  useAt,
  walkthroughOf,
} from '../helpers/review-package.js';

const send = symbolAt('src/a.ts', 'send');
const refund = symbolAt('src/b.ts', 'refund');
const settle = symbolAt('src/c.ts', 'settle');
const between = symbolAt('src/d.ts', 'between');

const STORIES = [
  story(modified(refund), fullStep(modified(settle), 1)),
  story(removed(send), fullStep(added(send), 1)),
];
const REVIEW_STORIES = storiesOf(STORIES);

function gapIn(symbol: SymbolId, use: EdgeUse) {
  return { edge: gap(symbol, 'x(...)', UnresolvedReason.noSymbol), uses: [use] };
}

function groups(facts: Fact[], edgeUses: ReturnType<typeof gapIn>[] = []): FactGroup[] {
  const context = { symbols: [unchanged(between, 12)], edges: [], frontier: [] };

  return factGroups(walkthroughOf({ stories: STORIES, facts, edgeUses, context }), REVIEW_STORIES);
}

function circle(...path: [SymbolId, SymbolId, ...SymbolId[]]): Fact {
  return {
    kind: FactKind.circularDependency,
    from: path.at(-2) ?? path[0],
    to: path[0],
    path,
  };
}

function names(group: FactGroup | undefined): (string | undefined)[] | undefined {
  return group?.found.map(({ code }) => code.symbol.qualifiedName);
}

describe('factGroups', () => {
  it('has one group per kind of fact, the three warnings first, empty ones included', () => {
    expect(groups([])).toEqual([
      { kind: FactKind.callersNotUpdated, found: [] },
      { kind: FactKind.circularDependency, found: [] },
      { kind: FactKind.gap, found: [] },
      { kind: FactKind.widelyUsed, found: [] },
      { kind: FactKind.noChangedTest, found: [] },
    ]);
  });

  it('gives the fact that no changed test imports code to the new piece of a name', () => {
    const [, , , , untested] = groups([
      { kind: FactKind.noChangedTest, symbol: send },
      { kind: FactKind.noChangedTest, symbol: refund },
    ]);

    expect(untested?.found.map(({ code }) => [code.symbol, code.piece?.change.change])).toEqual([
      [refund, ChangeKind.modified],
      [send, ChangeKind.added],
    ]);
    expect(untested).not.toHaveProperty('lostImports');
  });

  it('says which imports of changed tests keep that fact from being given, and only there', () => {
    const lost = { repoId: refund.repoId, filePath: 'src/b.test.ts', specifier: '@app/b' };
    const found = factGroups(
      walkthroughOf({ stories: STORIES, unresolvedTestImports: [lost] }),
      REVIEW_STORIES,
    );

    expect(found.filter((group) => 'lostImports' in group)).toEqual([
      { kind: FactKind.noChangedTest, found: [], lostImports: [lost] },
    ]);
  });

  it('lists the pieces of a kind in the order of the stories, not of the facts', () => {
    const [, , gaps] = groups([
      { kind: FactKind.gap, symbol: send },
      { kind: FactKind.gap, symbol: settle },
      { kind: FactKind.gap, symbol: refund },
    ]);

    expect(gaps?.found.map(({ code }) => [code.symbol, code.piece?.storyNumber])).toEqual([
      [refund, 1],
      [settle, 1],
      [send, 2],
    ]);
  });

  it('keeps a fact about code no story shows, after the others, by name and file', () => {
    const [, , gaps] = groups([
      { kind: FactKind.gap, symbol: between },
      { kind: FactKind.gap, symbol: refund },
    ]);

    expect(names(gaps)).toEqual(['refund', 'between']);
    expect(gaps?.found[1]?.code.piece).toBeUndefined();
  });

  it('gives the fact of a name that was removed and added again to the added piece, once', () => {
    const found = groups([
      { kind: FactKind.callersNotUpdated, symbol: send },
      { kind: FactKind.widelyUsed, symbol: send, users: 3 },
      circle(send, refund, send),
    ]);

    expect(
      found.flatMap(({ found: facts }) => facts.map(({ code }) => code.piece?.change.change)),
    ).toEqual([ChangeKind.added, ChangeKind.added, ChangeKind.added]);
  });

  it('gives a gap to the removed piece of such a name only when no gap is in the new code', () => {
    const old = gapIn(send, useAt(4, { side: Side.base }));
    const facts: Fact[] = [{ kind: FactKind.gap, symbol: send }];
    const ownerOf = (edgeUses: ReturnType<typeof gapIn>[]): (ChangeKind | undefined)[] =>
      (groups(facts, edgeUses)[2]?.found ?? []).map(({ code }) => code.piece?.change.change);

    expect(ownerOf([old])).toEqual([ChangeKind.removed]);
    expect(ownerOf([old, gapIn(send, useAt(8))])).toEqual([ChangeKind.added]);
    expect(ownerOf([gapIn(refund, useAt(8)), old])).toEqual([ChangeKind.removed]);
  });

  it('puts a circular dependency at the piece it closes at, written out with every place', () => {
    const [, circles] = groups([circle(refund, between, settle, refund)]);

    expect(names(circles)).toEqual(['refund']);
    expect(
      circles?.found[0]?.circle?.map(({ symbol, place, piece }) => [
        symbol.qualifiedName,
        place.line,
        piece?.storyNumber,
      ]),
    ).toEqual([
      ['refund', undefined, 1],
      ['between', 12, undefined],
      ['settle', undefined, 1],
      ['refund', undefined, 1],
    ]);
  });

  it('lists two circles that close at one piece, and gives the number of users', () => {
    const found = groups([
      circle(refund, send, refund),
      circle(refund, settle, refund),
      { kind: FactKind.widelyUsed, symbol: settle, users: 7 },
    ]);

    expect(
      found[1]?.found.map((fact) => fact.circle?.map(({ symbol }) => symbol.qualifiedName)),
    ).toEqual([
      ['refund', 'send', 'refund'],
      ['refund', 'settle', 'refund'],
    ]);
    expect(found[3]?.found.map(({ users }) => users)).toEqual([7]);
  });
});

describe('storyWarnings', () => {
  it('gives the different pieces of the story that have each kind of warning, and no other kind', () => {
    const found = groups([
      { kind: FactKind.gap, symbol: refund },
      { kind: FactKind.gap, symbol: settle },
      { kind: FactKind.gap, symbol: send },
      { kind: FactKind.widelyUsed, symbol: refund, users: 3 },
      circle(refund, send, refund),
      circle(refund, settle, refund),
    ]);

    expect(
      REVIEW_STORIES.map((entry) =>
        storyWarnings(entry, found).map(({ kind, pieces }) => [
          kind,
          pieces.map(({ change }) => change.symbol.qualifiedName),
        ]),
      ),
    ).toEqual([
      [
        [FactKind.circularDependency, ['refund']],
        [FactKind.gap, ['refund', 'settle']],
      ],
      [[FactKind.gap, ['send']]],
    ]);
  });
});
