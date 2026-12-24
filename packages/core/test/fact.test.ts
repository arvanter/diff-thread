import { describe, expect, it } from 'vitest';
import { FactKind, WIDELY_USED_THRESHOLD } from '../src/types/index.js';

describe('fact value sets', () => {
  it('has exactly the five fact kinds', () => {
    expect(Object.values(FactKind)).toEqual([
      'callers-not-updated',
      'circular-dependency',
      'gap',
      'widely-used',
      'no-changed-test',
    ]);
  });

  it('calls a symbol widely used from three users up', () => {
    expect(WIDELY_USED_THRESHOLD).toBe(3);
  });
});
