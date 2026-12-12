import { describe, expect, it } from 'vitest';
import { EdgeKind, UnresolvedReason } from '../src/types/index.js';

describe('edge value sets', () => {
  it('has exactly the three edge kinds', () => {
    expect(Object.values(EdgeKind)).toEqual(['call', 'reference', 'type-usage']);
  });

  it('has distinct kebab-case unresolved reasons', () => {
    const reasons = Object.values(UnresolvedReason);

    expect(new Set(reasons).size).toBe(reasons.length);
    expect(reasons.every((reason) => /^[a-z]+(?:-[a-z]+)*$/.test(reason))).toBe(true);
    expect(reasons).toEqual([
      'interface-member',
      'abstract-member',
      'injection-token',
      'callback-parameter',
      'callback-property',
      'local-variable',
      'dynamic-property-access',
      'any-typed',
      'no-symbol',
      'unresolved-import',
      'dependency-import-unresolved',
      'template-member',
    ]);
  });
});
