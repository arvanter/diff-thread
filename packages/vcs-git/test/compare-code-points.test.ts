import { describe, expect, it } from 'vitest';
import { compareCodePoints } from '../src/compare-code-points.js';

describe('compareCodePoints', () => {
  it('orders by code point, not UTF-16 unit or locale', () => {
    const sorted = ['b', 'B', 'a', '\u{1F600}', '\uFF5E', 'ab', ''].sort(compareCodePoints);

    expect(sorted).toEqual(['', 'B', 'a', 'ab', 'b', '\uFF5E', '\u{1F600}']);
  });
});
