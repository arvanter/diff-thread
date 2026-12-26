import { describe, expect, it } from 'vitest';
import { amountOfLines, amountOfPieces, listOf } from '../../src/text/amounts.js';

describe('an amount in words', () => {
  it('has a comma in every large number, wherever it stands in the sentence', () => {
    expect(amountOfPieces(1234)).toBe('1,234 pieces of code');
    expect(amountOfLines({ added: 1234, removed: 5678 })).toBe('1,234 lines added, 5,678 removed');
    expect(amountOfLines({ added: 0, removed: 5678 })).toBe('5,678 lines removed');
  });
});

describe('a list in words', () => {
  it('has commas, and "and" before the last', () => {
    expect(listOf(['a'])).toBe('a');
    expect(listOf(['a', 'b'])).toBe('a and b');
    expect(listOf(['a', 'b', 'c'])).toBe('a, b and c');
  });
});
