import { Side } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { LimitKind } from '../../src/model/file-limits.js';
import { placeMarks, type PlaceMark } from '../../src/model/place-marks.js';
import { SetAsideKind } from '../../src/model/set-aside.js';
import { fileOf, lines } from '../helpers/code-rows.js';
import { placeAt } from '../helpers/link-places.js';

const own = SetAsideKind.tests;

const inShort = ({ number, row, isChanged }: PlaceMark): unknown[] => [number, row, isChanged];

describe('placeMarks', () => {
  const file = fileOf(...lines(2), ...lines(1, '-', own), ...lines(2, '+', own), ...lines(2));

  it('has each place in the file at the row it ends in, with its number among all of them', () => {
    const places = [
      placeAt([1, 0], [1, 4]),
      placeAt([3, 0], [3, 4], { filePath: 'src/other.ts' }),
      placeAt([5, 0], [6, 4]),
    ];

    expect(placeMarks(places, file).map(inShort)).toEqual([
      [1, 0, false],
      [3, 6, false],
    ]);
    expect(placeMarks(places, file)[0]?.place).toBe(places[0]);
  });

  it('is on a line that changed when one of its lines did, on its own side', () => {
    const places = [
      placeAt([3, 0], [3, 4]),
      placeAt([2, 0], [3, 1]),
      placeAt([4, 0], [5, 1]),
      placeAt([3, 0], [3, 4], { side: Side.base }),
      placeAt([4, 0], [4, 4], { side: Side.base }),
    ];

    expect(placeMarks(places, file).map(({ isChanged }) => isChanged)).toEqual([
      true,
      true,
      true,
      true,
      false,
    ]);
  });

  it('doesn’t say whether its line changed when that isn’t known', () => {
    const limited = { ...file, limits: [{ kind: LimitKind.changedLines }] };
    const places = [placeAt([1, 0], [1, 4]), placeAt([3, 0], [3, 4])];
    const [first] = placeMarks(places, limited);

    expect(placeMarks(places, limited).map(inShort)).toEqual([
      [1, 0, undefined],
      [2, 3, true],
    ]);
    expect(first && 'isChanged' in first).toBe(false);
  });

  it('is the first row of a template whose exact place isn’t known, with nothing on its line', () => {
    const places = [placeAt([2, 0], [5, 4], { isExact: false })];

    expect(placeMarks(places, file).map(inShort)).toEqual([[1, 1, undefined]]);
  });

  it('leaves out a place whose line is not in the package', () => {
    expect(placeMarks([placeAt([40, 0], [40, 4]), placeAt([1, 0], [1, 2])], file)).toMatchObject([
      { number: 2, row: 0 },
    ]);
  });

  it('doesn’t call a place unchanged of which not every line is here', () => {
    const { rowAt } = file;
    const withHole = {
      ...file,
      rowAt: (side: Side, line: number) => (line === 5 ? undefined : rowAt(side, line)),
    };

    expect(placeMarks([placeAt([1, 0], [6, 4])], withHole).map(inShort)).toEqual([[1, 6, true]]);
    expect(placeMarks([placeAt([5, 0], [6, 4])], withHole).map(inShort)).toEqual([
      [1, 6, undefined],
    ]);
  });

  it('is found by the old path in the old code of a renamed file', () => {
    const renamed = { ...file, oldFilePath: 'src/old.ts' };
    const places = [
      placeAt([1, 0], [1, 4], { side: Side.base, filePath: 'src/old.ts' }),
      placeAt([1, 0], [1, 4], { side: Side.base }),
    ];

    expect(placeMarks(places, renamed).map(({ number }) => number)).toEqual([1]);
  });
});
