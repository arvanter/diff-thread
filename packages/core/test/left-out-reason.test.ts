import { describe, expect, it } from 'vitest';
import { LeftOutReason, MAX_CONTENT_BYTES } from '../src/types/index.js';

describe('leaving content out of a review package', () => {
  it('has exactly three reasons', () => {
    expect(Object.values(LeftOutReason)).toEqual(['binary', 'too-large', 'not-utf-8']);
  });

  it('holds at most one million bytes of a file', () => {
    expect(MAX_CONTENT_BYTES).toBe(1_000_000);
  });
});
