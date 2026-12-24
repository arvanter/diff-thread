import { describe, expect, it } from 'vitest';
import { listOf } from '../src/amounts.js';

describe('a list in words', () => {
  it('has commas, and "and" before the last', () => {
    expect(listOf(['a'])).toBe('a');
    expect(listOf(['a', 'b'])).toBe('a and b');
    expect(listOf(['a', 'b', 'c'])).toBe('a, b and c');
  });
});
