import { describe, expect, it } from 'vitest';
import { lineRanges } from '../src/line-ranges.js';

describe('lineRanges', () => {
  it('merges runs of consecutive lines and keeps single lines', () => {
    expect(lineRanges([1, 2, 3, 5, 7, 8])).toBe('1-3, 5, 7-8');
  });

  it('prints one line on its own', () => {
    expect(lineRanges([42])).toBe('42');
  });

  it('orders the lines and drops repeats before merging', () => {
    expect(lineRanges([9, 3, 4, 3])).toBe('3-4, 9');
  });

  it('prints nothing for no lines', () => {
    expect(lineRanges([])).toBe('');
  });
});
