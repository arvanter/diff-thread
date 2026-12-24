import { MechanicalReason, UnresolvedReason } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import type { OpenedPart } from '../../src/code/shown-rows.js';
import { codeFiles } from '../../src/model/code-files.js';
import { codeParts } from '../../src/model/code-parts.js';
import { codeRefs } from '../../src/model/code-refs.js';
import { gapMarks } from '../../src/model/gap-marks.js';
import { reviewOf } from '../../src/model/review.js';
import { markedFile } from '../helpers/marked-file.js';
import {
  REPO,
  fullStep,
  gap,
  modified,
  packageOf,
  story,
  symbolAt,
  useAt,
} from '../helpers/review-package.js';
import { onBothSides } from '../helpers/small-change.js';
import { tableProblems } from '../helpers/table-rules.js';

const FILE = 'src/long.ts';
const COUNT = 3_000;
const STEP = 100;

/** A line for each index: every seventh is replaced, and every fiftieth starts five new ones. */
const MARKED = Array.from({ length: COUNT }, (_, index) => {
  const text = `line ${String(index)}`;

  if (index % 50 >= 45) {
    return [`+${text}`];
  }

  return index % 7 === 0 && index % STEP > 60 ? [`-${text}`, `+${text}!`] : [` ${text}`];
}).flat();

/** Functions of 90 lines, each in a class that is the whole file, and one of 1,500 lines. */
function longPackage(): ReturnType<typeof packageOf> {
  const { source, hunk } = markedFile(FILE, MARKED);
  const hunkAt = (first: number, count: number): ReturnType<typeof hunk> =>
    hunk(first, first + count - 1);
  const starts = Array.from({ length: MARKED.length / STEP }, (_, index) => index * STEP);
  const names = starts.map((start) => symbolAt(FILE, `Long.method${String(start)}`));
  const changes = starts.map((start, index) =>
    modified(names[index] ?? symbolAt(FILE, ''), hunkAt(start, STEP / 2)),
  );
  const whole = symbolAt(FILE, 'Long');

  return packageOf(
    {
      stories: [
        story(
          modified(whole, ...starts.map((start) => hunkAt(start + STEP / 2, 20))),
          ...changes.map((change) => fullStep(change, 1)),
        ),
      ],
      mechanicalChanges: [
        {
          repoId: REPO,
          filePath: FILE,
          reason: MechanicalReason.formattingOnly,
          hunks: [...starts.map((start) => hunkAt(start + 70, 30)), hunk(starts.length * STEP)],
        },
      ],
      symbolRanges: [
        onBothSides(whole, [2, 2_600]),
        ...names.map((symbol, index) => onBothSides(symbol, [index * 90 + 3, index * 90 + 90])),
      ],
      edgeUses: names.map((symbol, index) => ({
        edge: gap(symbol, 'x()', UnresolvedReason.noSymbol),
        uses: [useAt(index * 90 + 33), useAt(index * 90 + 80)],
      })),
    },
    { sources: [source] },
  );
}

describe('a long file', () => {
  it('has the same rules as a short one: no line twice, every owner and gap told, some code at first', () => {
    const reviewPackage = longPackage();
    const review = reviewOf(reviewPackage);
    const files = codeFiles(reviewPackage, review);
    const { ofCode } = codeParts(reviewPackage.walkthrough, files);
    const refTo = codeRefs(review.stories, reviewPackage.walkthrough);
    const gapsIn = gapMarks(review.gaps);
    const pieces = review.stories.flatMap((entry) => entry.pieces);
    const opened = pieces.flatMap((piece) =>
      ofCode(refTo(piece.change.symbol)).flatMap((part): OpenedPart[] => [
        { ...part, owner: piece, gaps: gapsIn(part.file) },
        { ...part, gaps: [] },
        { ...part, runs: [], gaps: [] },
      ]),
    );

    expect(files.listedAs({ repoId: REPO, filePath: FILE })?.limits).toEqual([]);
    expect(opened.length).toBeGreaterThan(90);
    expect(opened.flatMap(tableProblems)).toEqual([]);
  }, 30_000);
});
