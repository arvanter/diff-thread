import { describe, expect, it } from 'vitest';
import type { DeclarationPosition } from '../src/pipeline/index.js';
import { compareDeclarations } from '../src/pipeline/graph-positions.js';

function declared(
  place: { repoId?: string; filePath?: string; qualifiedName?: string },
  line = 5,
  column = 5,
): DeclarationPosition {
  return { symbol: { repoId: 'm', filePath: 'm', qualifiedName: 'm', ...place }, line, column };
}

describe('compareDeclarations', () => {
  it.each([
    ['repo before path', declared({ repoId: 'a', filePath: 'z' }, 9), declared({})],
    ['path before line', declared({ filePath: 'a' }, 9), declared({})],
    ['line before column', declared({ qualifiedName: 'z' }, 4, 9), declared({})],
    ['column before name', declared({ qualifiedName: 'z' }, 5, 4), declared({})],
    ['name last', declared({ qualifiedName: 'a' }), declared({})],
  ])('orders by %s', (_, first, second) => {
    expect(compareDeclarations(first, second)).toBeLessThan(0);
    expect(compareDeclarations(second, first)).toBeGreaterThan(0);
  });

  it('finds a declaration equal to itself', () => {
    expect(compareDeclarations(declared({}), declared({}))).toBe(0);
  });
});
