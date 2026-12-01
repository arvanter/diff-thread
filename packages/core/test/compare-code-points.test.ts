import { describe, expect, it } from 'vitest';
import { compareCodePoints } from '../src/util/index.js';

describe('compareCodePoints', () => {
  it('orders by code point, not UTF-16 unit or locale', () => {
    const sorted = ['b', 'B', 'a', '\u{1F600}', '～', 'ab', ''].sort(compareCodePoints);

    expect(sorted).toEqual(['', 'B', 'a', 'ab', 'b', '～', '\u{1F600}']);
  });

  it('returns 0 only for equal strings', () => {
    expect(compareCodePoints('src/a.ts', 'src/a.ts')).toBe(0);
    expect(compareCodePoints('src/a.ts', 'src/a.tsx')).toBeLessThan(0);
    expect(compareCodePoints('src/b.ts', 'src/a.ts')).toBeGreaterThan(0);
  });
});
