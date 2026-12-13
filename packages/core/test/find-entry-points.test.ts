import { describe, expect, it } from 'vitest';
import { findEntryPoints } from '../src/pipeline/index.js';
import { nameOf, reversedEdges, storyGraph, type StoryGraphSpec } from './helpers/story-graph.js';

function entryPointsOf(spec: StoryGraphSpec): string[] {
  return findEntryPoints(storyGraph(spec)).map(nameOf);
}

describe('findEntryPoints', () => {
  it('starts a chain of changed symbols at its head', () => {
    expect(entryPointsOf({ changed: ['a', 'b', 'c'], edges: ['a -> b', 'b -> c'] })).toEqual(['a']);
  });

  it('counts a path through unchanged code as reaching', () => {
    expect(entryPointsOf({ changed: ['a', 'c'], edges: ['a -> b', 'b -> c'] })).toEqual(['a']);
  });

  it('gives a cycle nothing outside reaches one entry point, the first in symbol order', () => {
    expect(entryPointsOf({ changed: ['y', 'x'], edges: ['x -> y', 'y -> x'] })).toEqual(['y']);
    expect(
      entryPointsOf({
        changed: [
          { name: 'y', line: 9 },
          { name: 'x', line: 3 },
        ],
        edges: ['x -> y', 'y -> x'],
      }),
    ).toEqual(['x']);
  });

  it('gives a cycle reached from outside no entry point of its own', () => {
    expect(
      entryPointsOf({ changed: ['x', 'y', 'w'], edges: ['x -> y', 'y -> x', 'w -> x'] }),
    ).toEqual(['w']);
  });

  it('ignores a self-edge', () => {
    expect(entryPointsOf({ changed: ['a'], edges: ['a -> a'] })).toEqual(['a']);
  });

  it('makes a symbol reached only through a cycle of unchanged code an entry point', () => {
    expect(entryPointsOf({ changed: ['a'], edges: ['a -> b', 'b -> a'] })).toEqual(['a']);
  });

  it('sorts entry points by path, then line, then column, then name, whatever the edge order', () => {
    const spec: StoryGraphSpec = {
      changed: [
        { name: 'src/z.ts#early', line: 1 },
        { name: 'src/a.ts#later', line: 20 },
        { name: 'src/a.ts#zeta', line: 5, column: 30 },
        { name: 'src/a.ts#beta', line: 5, column: 30 },
        { name: 'src/a.ts#alpha', line: 5, column: 40 },
        { name: 'src/a.ts#callee', line: 2 },
      ],
      edges: [
        'src/a.ts#later -> src/a.ts#callee',
        'src/z.ts#early -> shared',
        'shared -> src/a.ts#callee',
      ],
    };
    const expected = [
      'src/a.ts#beta',
      'src/a.ts#zeta',
      'src/a.ts#alpha',
      'src/a.ts#later',
      'src/z.ts#early',
    ];
    const { changes, graph } = storyGraph(spec);

    expect(entryPointsOf(spec)).toEqual(expected);
    expect(findEntryPoints({ changes, graph: reversedEdges(graph) }).map(nameOf)).toEqual(expected);
    expect(findEntryPoints({ changes: [...changes].reverse(), graph }).map(nameOf)).toEqual(
      expected,
    );
  });

  it('gives nothing for no changes', () => {
    expect(entryPointsOf({ changed: [] })).toEqual([]);
  });
});
