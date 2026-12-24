import {
  EdgeKind,
  MechanicalReason,
  Side,
  UnresolvedReason,
  type EdgeUse,
  type SymbolId,
  type Walkthrough,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import type { SpotLines } from '../../src/model/code-spots.js';
import { countGaps, gapGroups, type GapGroup } from '../../src/model/gaps.js';
import { storiesOf } from '../../src/model/stories.js';
import {
  REPO,
  added,
  fullStep,
  gap,
  modified,
  removed,
  story,
  symbolAt,
  useAt,
  walkthroughOf,
} from '../helpers/review-package.js';

const refund = symbolAt('src/refund.ts', 'refund');
const page = symbolAt('src/page.ts', 'Page.<template>');

function groups(parts: Partial<Walkthrough>): GapGroup[] {
  const walkthrough = walkthroughOf(parts);

  return gapGroups(walkthrough, storiesOf(walkthrough.stories));
}

function placesFor(
  from: SymbolId,
  uses: EdgeUse[],
  parts: Partial<Walkthrough> = {},
): SpotLines[] | undefined {
  const edge = gap(from, 'x(...)', UnresolvedReason.noSymbol);

  return groups({ ...parts, edgeUses: [{ edge, uses }] })[0]?.gaps[0]?.places;
}

describe('gapGroups', () => {
  it('puts the gaps of one reason together, in the order the Walkthrough lists them, links left out', () => {
    const edges = [
      gap(refund, 'a(...)', UnresolvedReason.localVariable),
      { resolved: true, from: refund, to: page, kind: EdgeKind.call } as const,
      gap(refund, 'b(...)', UnresolvedReason.interfaceMember),
      gap(refund, 'c(...)', UnresolvedReason.localVariable),
    ];
    const found = groups({ edgeUses: edges.map((edge) => ({ edge, uses: [useAt(3)] })) });

    expect(found.map(({ reason, gaps }) => [reason, gaps.map(({ text }) => text)])).toEqual([
      [UnresolvedReason.localVariable, ['a(...)', 'c(...)']],
      [UnresolvedReason.interfaceMember, ['b(...)']],
    ]);
    expect(countGaps(found)).toBe(3);
  });

  it('says what kind of use it is and the piece it is in, with its story', () => {
    const edge = { ...gap(refund, 'Money', UnresolvedReason.anyTyped), kind: EdgeKind.typeUsage };
    const [group] = groups({
      stories: [story(modified(refund))],
      edgeUses: [{ edge, uses: [useAt(3)] }],
    });

    expect(group?.gaps).toMatchObject([
      { kind: EdgeKind.typeUsage, code: { symbol: refund, piece: { storyNumber: 1 } } },
    ]);
  });

  it('gives a gap in old code to the removed piece of a name that was added again', () => {
    const edge = gap(refund, 'old(...)', UnresolvedReason.noSymbol);
    const [group] = groups({
      stories: [story(added(refund), fullStep(removed(refund), 1))],
      edgeUses: [{ edge, uses: [useAt(4, { side: Side.base })] }],
    });

    expect(group?.gaps[0]?.code.piece?.change.change).toBe('removed');
  });

  it('names a gap whose code no story shows by its name and file', () => {
    const [group] = groups({
      edgeUses: [{ edge: gap(refund, 'x', UnresolvedReason.noSymbol), uses: [useAt(4)] }],
    });

    expect(group?.gaps[0]?.code).toEqual({
      symbol: refund,
      place: { filePath: 'src/refund.ts', isOldCode: false },
    });
  });

  it('gives every line of a gap once, in the file of its code', () => {
    expect(placesFor(refund, [useAt(8), useAt(8), useAt(21)])).toEqual([
      { filePath: 'src/refund.ts', lines: [8, 21], isOldCode: false, isPartlyUnknown: false },
    ]);
  });

  it('gives the template file for a gap in one, and one place per file', () => {
    const uses = [
      useAt(2, { filePath: 'src/a.html' }),
      useAt(5, { filePath: 'src/a.html' }),
      useAt(1, { filePath: 'src/b.html' }),
    ];

    expect(placesFor(page, uses)).toEqual([
      { filePath: 'src/a.html', lines: [2, 5], isOldCode: false, isPartlyUnknown: false },
      { filePath: 'src/b.html', lines: [1], isOldCode: false, isPartlyUnknown: false },
    ]);
  });

  it('gives no line for a use whose place in the template is not known', () => {
    const file = { filePath: 'src/a.html' };

    expect(placesFor(page, [useAt(1, { ...file, exact: false })])).toEqual([
      { ...file, lines: [], isOldCode: false, isPartlyUnknown: true },
    ]);
    expect(placesFor(page, [useAt(1, { ...file, exact: false }), useAt(7, file)])).toEqual([
      { ...file, lines: [7], isOldCode: false, isPartlyUnknown: true },
    ]);
  });

  it('names the old path of a renamed file for a gap in old code, from any entry that has it', () => {
    const uses = [useAt(4, { side: Side.base })];
    const expected = [
      { filePath: 'src/before.ts', lines: [4], isOldCode: true, isPartlyUnknown: false },
    ];
    const change = { ...modified(refund), oldFilePath: 'src/before.ts' };

    expect(placesFor(refund, uses, { stories: [story(change)] })).toEqual(expected);
    expect(
      placesFor(refund, uses, {
        mechanicalChanges: [
          {
            repoId: REPO,
            filePath: 'src/refund.ts',
            oldFilePath: 'src/before.ts',
            reason: MechanicalReason.formattingOnly,
            hunks: [],
          },
        ],
      }),
    ).toEqual(expected);
    expect(placesFor(refund, uses)).toEqual([
      { filePath: 'src/refund.ts', lines: [4], isOldCode: true, isPartlyUnknown: false },
    ]);
    expect(placesFor(refund, [useAt(4)], { stories: [story(change)] })).toEqual([
      { filePath: 'src/refund.ts', lines: [4], isOldCode: false, isPartlyUnknown: false },
    ]);
  });
});
