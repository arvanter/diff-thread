import { describe, expect, it } from 'vitest';
import { findWithExactCase } from '../src/util/index.js';

describe('findWithExactCase', () => {
  it('takes the name as written, else its first other Unicode form by code point, in whatever order the folder lists them', () => {
    const composed = '\u1ec7.html';
    const partlyComposed = '\u1eb9\u0302.html';
    const decomposed = 'e\u0323\u0302.html';
    const find = (...listed: string[]): string | undefined =>
      findWithExactCase('/repo', composed, () => listed);

    expect(find(decomposed, composed)).toBe(composed);
    expect(find(composed, decomposed)).toBe(composed);
    expect(find(partlyComposed, decomposed)).toBe(decomposed);
    expect(find(decomposed, partlyComposed)).toBe(decomposed);
    expect(find('\u1ec6.html')).toBeUndefined();
  });
});
