import { describe, expect, it } from 'vitest';
import {
  firstRows,
  hiddenRuns,
  moreRows,
  showRows,
  wholeFile,
  withLink,
  type OpenedPart,
} from '../../src/code/shown-rows.js';
import type { CodeSpot } from '../../src/model/code-spots.js';
import type { RowRun } from '../../src/model/row-runs.js';
import { SetAsideKind } from '../../src/model/set-aside.js';
import { fileOf, lines, run, type MarkedLine } from '../helpers/code-rows.js';
import { gapIn } from '../helpers/gap-mark.js';
import { linkAt, placeAt } from '../helpers/link-places.js';

const own = SetAsideKind.tests;
const other = SetAsideKind.generated;
const changed = lines(1, '+', own);

/** Code from row 10 up to `last`, with other code before and after it. */
function partOf(code: readonly MarkedLine[], rest: Partial<OpenedPart> = {}): OpenedPart {
  return {
    file: fileOf(...lines(10), ...code, ...lines(50)),
    runs: [run(10, 9 + code.length)],
    owner: own,
    gaps: [],
    ...rest,
  };
}

describe('firstRows', () => {
  it('has all of the code when that is at most 80 rows, whatever changed in it', () => {
    expect(firstRows(partOf(lines(80)))).toEqual([run(10, 89)]);
    expect(firstRows(partOf([...changed, ...lines(79)]))).toEqual([run(10, 89)]);
  });

  it('folds what did not change in longer code, but not next to a change, its start or its end', () => {
    expect(firstRows(partOf([...lines(40), ...changed, ...lines(40)]))).toEqual([
      run(10, 14),
      run(45, 55),
      run(86, 90),
    ]);
  });

  it('folds no fewer than 20 rows', () => {
    const between = (count: number): RowRun[] =>
      firstRows(partOf([...changed, ...lines(count), ...changed, ...lines(80, '+', own)]));

    expect(between(19)).toEqual([run(10, 110)]);
    expect(between(20)).toEqual([run(10, 15), run(26, 111)]);
  });

  it('has the place it was opened for, wherever that is, with a few lines around it', () => {
    const { spot } = gapIn({ row: 0 });
    const at = (first: number, last: number): CodeSpot => ({
      ...spot,
      start: { line: first, column: 0 },
      end: { line: last, column: 1 },
    });
    const part = partOf(lines(200));

    expect(firstRows(part, at(151, 153))).toEqual([run(10, 89), run(145, 157)]);
    expect(firstRows(part, at(1, 1))).toEqual([run(0, 5), run(10, 89)]);
    expect(firstRows(part, at(260, 260))).toEqual([run(10, 89), run(254, 259)]);
    expect(firstRows(part, { ...at(151, 200), isExact: false })).toEqual([
      run(10, 89),
      run(145, 155),
    ]);
    expect(firstRows(part, { ...at(151, 153), filePath: 'src/other.ts' })).toEqual([run(10, 89)]);
  });

  it('keeps the rows next to a gap too', () => {
    const gaps = [gapIn({ row: 50 })];

    expect(firstRows(partOf(lines(81), { gaps }))).toEqual([run(10, 14), run(45, 55), run(86, 90)]);
  });

  it('has every place of a link with a few lines around it, wherever they are', () => {
    const link = linkAt(
      placeAt([51, 0], [51, 4]),
      placeAt([1, 0], [1, 4]),
      placeAt([151, 0], [153, 4]),
      placeAt([200, 0], [220, 4], { isExact: false }),
    );
    const [part = partOf([])] = withLink([partOf(lines(200))], link);

    expect(firstRows(part)).toEqual([
      run(0, 5),
      run(10, 14),
      run(45, 55),
      run(145, 157),
      run(194, 209),
    ]);
  });

  it('folds rows that changed elsewhere, and gaps outside the code do not count', () => {
    const code = [...changed, ...lines(40, '+', other), ...lines(40)];

    expect(firstRows(partOf(code, { gaps: [gapIn({ row: 5 }), gapIn({ row: 95 })] }))).toEqual([
      run(10, 15),
      run(86, 90),
    ]);
  });

  it('has the first 80 rows of longer code without a change or a gap', () => {
    const { owner: _, ...unchanged } = partOf(lines(81));
    const gaps = [gapIn({ row: 5 })];

    expect(firstRows(partOf([...lines(1, '-', other), ...lines(80)]))).toEqual([run(10, 89)]);
    expect(firstRows(partOf(lines(81), { gaps }))).toEqual([run(10, 89)]);
    expect(firstRows(unchanged)).toEqual([run(10, 89)]);
  });

  it('counts the code in all places of a file together, and folds in each of them', () => {
    const file = fileOf(...lines(20), ...changed, ...lines(99), ...changed, ...lines(100));
    const inPlaces = (...runs: RowRun[]): RowRun[] =>
      firstRows({ file, runs, owner: own, gaps: [] });

    expect(inPlaces(run(10, 49), run(100, 139))).toEqual([run(10, 49), run(100, 139)]);
    expect(inPlaces(run(10, 49), run(100, 140))).toEqual([
      run(10, 25),
      run(45, 49),
      run(100, 104),
      run(115, 125),
      run(136, 140),
    ]);
  });

  it('has at most 1,000 rows, even when all of them changed', () => {
    expect(firstRows(partOf(lines(1000, '+', own)))).toEqual([run(10, 1009)]);
    expect(firstRows(partOf(lines(1200, '+', own)))).toEqual([run(10, 1009)]);
  });

  it('has at most 1,000 rows, also where many of them are too few to hide', () => {
    const file = fileOf(
      ...Array.from({ length: 1_000 }, () => [...changed, ...lines(3)]).flat(),
      ...lines(10),
    );
    const runs = Array.from({ length: 1_000 }, (_, index) => run(4 * index, 4 * index));
    const part = { file, runs, owner: own, gaps: [] };
    const { spot } = gapIn({ row: 0 });

    expect(firstRows(part)).toEqual([run(0, 999)]);
    expect(
      firstRows(part, {
        ...spot,
        start: { line: 2_001, column: 0 },
        end: { line: 2_001, column: 1 },
      }),
    ).toEqual([run(0, 999), run(1_995, 2_005)]);
  });

  it('never hides three rows or fewer', () => {
    const file = fileOf(...lines(20));
    const inFile = (first: number, last: number): RowRun[] =>
      firstRows({ file, runs: [run(first, last)], gaps: [] });

    expect(inFile(3, 16)).toEqual([run(0, 19)]);
    expect(inFile(4, 15)).toEqual([run(4, 15)]);
  });

  it('is empty when no line of the code is known', () => {
    expect(firstRows(partOf(lines(3), { runs: [] }))).toEqual([]);
  });
});

describe('hiddenRuns', () => {
  it('has what is above, between and below the shown rows', () => {
    expect(hiddenRuns([run(4, 5), run(9, 9)], 20)).toEqual([run(0, 3), run(6, 8), run(10, 19)]);
    expect(hiddenRuns([run(0, 5), run(7, 19)], 20)).toEqual([run(6, 6)]);
    expect(hiddenRuns([], 20)).toEqual([run(0, 19)]);
    expect(hiddenRuns([], 0)).toEqual([]);
  });
});

describe('showRows', () => {
  it('adds rows, and what would be three hidden rows or fewer next to them', () => {
    expect(showRows([run(10, 20)], [run(21, 40)], 100)).toEqual([run(10, 40)]);
    expect(showRows([run(10, 20)], [run(24, 40)], 100)).toEqual([run(10, 40)]);
    expect(showRows([run(10, 20)], [run(25, 40)], 100)).toEqual([run(10, 20), run(25, 40)]);
    expect(showRows([run(10, 20)], [run(3, 9)], 23)).toEqual([run(0, 22)]);
  });
});

describe('moreRows', () => {
  it('goes on for 20 rows from the code above and up to the code below, or shows them all', () => {
    expect(moreRows(run(30, 90), 200)).toEqual({
      after: run(30, 49),
      before: run(71, 90),
      all: run(30, 90),
    });
  });

  it('goes only one way at the start and at the end of the file', () => {
    expect(moreRows(run(0, 40), 200)).toEqual({ before: run(21, 40), all: run(0, 40) });
    expect(moreRows(run(100, 199), 200)).toEqual({ after: run(100, 119), all: run(100, 199) });
  });

  it('goes on from the start when nothing is shown', () => {
    expect(moreRows(run(0, 99), 100)).toEqual({ after: run(0, 19), all: run(0, 99) });
  });

  it('has only one step for 23 rows or fewer, as three are never left hidden', () => {
    expect(moreRows(run(30, 52), 200)).toEqual({ all: run(30, 52) });
    expect(moreRows(run(30, 53), 200)).toHaveProperty('after');
  });

  it('shows at most 10,000 rows at once, next to the code', () => {
    expect(moreRows(run(30, 20_029), 50_000).all).toEqual(run(30, 10_029));
    expect(moreRows(run(0, 19_999), 50_000).all).toEqual(run(10_000, 19_999));
  });
});

describe('wholeFile', () => {
  it('shows every row', () => {
    expect(wholeFile([run(10, 20), run(40, 50)], 100)).toEqual([run(0, 99)]);
  });

  it('shows at most 10,000 rows more, from the top', () => {
    expect(wholeFile([run(4000, 4999)], 30_000)).toEqual([run(0, 10_999)]);
  });
});
