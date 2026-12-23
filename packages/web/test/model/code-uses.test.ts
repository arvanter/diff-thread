import {
  EdgeKind,
  Side,
  UnresolvedReason,
  type EdgeUses,
  type SymbolId,
  type Walkthrough,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { codeLinks } from '../../src/model/code-links.js';
import { codeRefs, type CodeRef } from '../../src/model/code-refs.js';
import { codeUses, type CodeUses, type LinkedCode } from '../../src/model/code-uses.js';
import { storiesOf } from '../../src/model/stories.js';
import {
  added,
  call,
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

const pay = symbolAt('src/pay.ts', 'pay');
const send = symbolAt('src/send.ts', 'send');
const page = symbolAt('src/page.ts', 'page');
const log = symbolAt('src/log.ts', 'log');
const clock = symbolAt('src/clock.ts', 'clock');

function linked(from: SymbolId, to: SymbolId, ...lines: number[]): EdgeUses {
  return { edge: call(from, to), uses: lines.map((line) => useAt(line)) };
}

function usesIn(parts: Partial<Walkthrough>): {
  refTo: (symbol: SymbolId, isOldCode?: boolean) => CodeRef;
  usesOf: (code: CodeRef) => CodeUses;
} {
  const walkthrough = walkthroughOf(parts);
  const stories = storiesOf(walkthrough.stories);
  const refTo = codeRefs(stories, walkthrough);

  return {
    refTo: (symbol, isOldCode = false) => refTo(symbol, { isOldCode }),
    usesOf: codeUses(codeLinks(walkthrough, stories), stories),
  };
}

function names(found: readonly LinkedCode[]): string[] {
  return found.map(({ code }) => code.symbol.qualifiedName);
}

const STORIES = [story(modified(page), fullStep(modified(pay), 1), fullStep(modified(send), 2))];
const CONTEXT = { symbols: [unchanged(clock, 3), unchanged(log, 9)], edges: [], frontier: [] };

describe('codeUses', () => {
  it('lists what a piece uses and what uses it, changed code in reading order and then the rest', () => {
    const { refTo, usesOf } = usesIn({
      stories: STORIES,
      context: CONTEXT,
      edgeUses: [
        linked(pay, log, 4),
        linked(pay, clock, 5),
        linked(pay, send, 6),
        linked(clock, pay, 7),
        linked(send, pay, 9),
        linked(page, pay, 8),
      ],
    });
    const { uses, usedBy } = usesOf(refTo(pay));

    expect(names(uses)).toEqual(['send', 'log', 'clock']);
    expect(names(usedBy)).toEqual(['page', 'send', 'clock']);
    expect(uses.map(({ code }) => code.piece?.storyNumber)).toEqual([1, undefined, undefined]);
    expect(usesOf(refTo(clock)).uses.map(({ code }) => code.piece)).toHaveLength(1);
  });

  it('has one entry for each other piece of code, with every kind of use and every place', () => {
    const { refTo, usesOf } = usesIn({
      stories: STORIES,
      edgeUses: [
        { edge: { ...call(pay, send), kind: EdgeKind.typeUsage }, uses: [useAt(2)] },
        linked(pay, send, 7, 4),
        { edge: { ...call(pay, send), kind: EdgeKind.reference }, uses: [useAt(4)] },
      ],
    });
    const { uses } = usesOf(refTo(pay));

    expect(uses).toHaveLength(1);
    expect(uses[0]?.kinds).toEqual([EdgeKind.call, EdgeKind.reference, EdgeKind.typeUsage]);
    expect(uses[0]?.spots.map(({ filePath }) => filePath)).toEqual(Array(4).fill('src/pay.ts'));
    expect(uses[0]?.spots.map(({ start }) => start.line)).toEqual([2, 7, 4, 4]);
    expect(usesOf(refTo(send)).usedBy[0]?.spots).toEqual(uses[0]?.spots);
  });

  it('leaves out gaps, and code that uses itself is on both lists', () => {
    const { refTo, usesOf } = usesIn({
      stories: STORIES,
      edgeUses: [
        { edge: gap(pay, 'x()', UnresolvedReason.noSymbol), uses: [useAt(3)] },
        linked(pay, pay, 5),
      ],
    });
    const { uses, usedBy } = usesOf(refTo(pay));

    expect([names(uses), names(usedBy)]).toEqual([['pay'], ['pay']]);
  });

  it('says which uses only the old code had, with their place in the old file', () => {
    const { refTo, usesOf } = usesIn({
      stories: [
        story({ ...modified(pay), oldFilePath: 'src/was.ts' }, fullStep(modified(send), 1)),
      ],
      context: CONTEXT,
      edgeUses: [
        { edge: call(pay, send), uses: [useAt(4, { side: Side.base })] },
        linked(pay, log, 5),
      ],
    });
    const { uses } = usesOf(refTo(pay));

    expect(uses.map(({ isOldUse }) => isOldUse)).toEqual([true, false]);
    expect(uses[0]?.spots[0]).toMatchObject({ filePath: 'src/was.ts', side: Side.base });
  });

  it('counts a use as new when any kind of it is in the new code', () => {
    const { refTo, usesOf } = usesIn({
      stories: STORIES,
      edgeUses: [
        { edge: call(pay, send), uses: [useAt(4, { side: Side.base })] },
        { edge: { ...call(pay, send), kind: EdgeKind.typeUsage }, uses: [useAt(2)] },
      ],
    });

    expect(usesOf(refTo(pay)).uses.map(({ isOldUse }) => isOldUse)).toEqual([false]);
  });

  it('keeps the uses of a name that was removed and added again apart', () => {
    const { refTo, usesOf } = usesIn({
      stories: [story(added(pay), fullStep(removed(pay), 1), fullStep(modified(send), 1))],
      context: CONTEXT,
      edgeUses: [
        linked(pay, send, 4),
        { edge: call(pay, log), uses: [useAt(4, { side: Side.base })] },
      ],
    });

    expect(names(usesOf(refTo(pay)).uses)).toEqual(['send']);
    expect(names(usesOf(refTo(pay, true)).uses)).toEqual(['log']);
    expect(usesOf(refTo(log)).usedBy[0]?.code.piece?.change.change).toBe('removed');
  });

  it('says that a component uses the template it shares, though the link is the other way round', () => {
    const template = symbolAt('src/shared.html', '<template>');
    const { refTo, usesOf } = usesIn({
      stories: [story(modified(template), fullStep(modified(page), 1))],
      edgeUses: [{ edge: call(template, page), uses: [] }],
    });

    expect(usesOf(refTo(template))).toMatchObject({
      uses: [],
      usedBy: [{ code: { symbol: page }, spots: [], isOldUse: false }],
    });
    expect(usesOf(refTo(page))).toMatchObject({
      uses: [{ code: { symbol: template }, spots: [], isOldUse: false }],
      usedBy: [],
    });
  });

  it('is empty for code without a link', () => {
    const { refTo, usesOf } = usesIn({ stories: STORIES });

    expect(usesOf(refTo(pay))).toEqual({ uses: [], usedBy: [] });
  });
});
