import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TIMES, shareOf, wayAfter } from '../../../src/map/movement/curve.js';
import { found } from '../../helpers/found.js';

const VALUES = readFileSync(
  path.resolve(import.meta.dirname, '../../../src/ui/values.css'),
  'utf8',
);

const valueOf = (name: string): string =>
  found(new RegExp(`--${name}: (?<value>[^;]+);`, 'u').exec(VALUES)?.groups?.value);

/** Goes along the curve in tiny steps, in place of looking for the one point. */
function wayOnCurve([x1 = 0, y1 = 0, x2 = 0, y2 = 0]: readonly number[], time: number): number {
  const at = (t: number, first: number, second: number): number =>
    3 * (1 - t) ** 2 * t * first + 3 * (1 - t) * t ** 2 * second + t ** 3;
  let t = 0;

  while (at(t, x1, x2) < time) {
    t += 0.000_01;
  }

  return at(t, y1, y2);
}

describe('the curve of a movement', () => {
  it('is the one of the styles, at twenty moments', () => {
    const numbers = [...valueOf('ease').matchAll(/[\d.]+/gu)].map(([number]) => Number(number));

    expect(numbers).toHaveLength(4);

    for (let i = 1; i <= 20; i++) {
      expect(wayAfter(i / 21)).toBeCloseTo(wayOnCurve(numbers, i / 21), 3);
    }
  });

  it('begins at 0 and ends at 1, also before and after that', () => {
    expect([-1, 0, 1, 2].map(wayAfter)).toEqual([0, 0, 1, 1]);
  });

  it('takes as long as the styles say', () => {
    expect([valueOf('time-open'), valueOf('time-move')]).toEqual([
      `${String(TIMES.open)}ms`,
      `${String(TIMES.move)}ms`,
    ]);
  });
});

describe('a share of the way', () => {
  it('goes from 0 to 1 between its two ends', () => {
    expect([0, 0.2, 0.3, 0.4, 1].map((way) => shareOf(way, 0.2, 0.4))).toEqual([
      0,
      0,
      expect.closeTo(0.5),
      1,
      1,
    ]);
  });
});
