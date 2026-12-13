import { describe, expect, it } from 'vitest';
import { storyLinks, type StoryLinks } from '../src/pipeline/story-links.js';
import { ChangeKind, symbolIdToKey } from '../src/types/index.js';
import {
  nameOf,
  reversedEdges,
  storyGraph,
  symbolOf,
  type StoryGraphSpec,
} from './helpers/story-graph.js';

function linksOf(links: StoryLinks, name: string): string[] {
  return (links.links.get(symbolIdToKey(symbolOf(name))) ?? []).map((link) => {
    const target = links.nodes.get(link.target);
    const via = link.via.length === 0 ? '' : ` (via ${link.via.map(nameOf).join(', ')})`;

    return `${target === undefined ? '?' : nameOf(target.symbol)}${via}`;
  });
}

function build(spec: StoryGraphSpec): StoryLinks {
  const { changes, graph } = storyGraph(spec);

  return storyLinks(changes, graph);
}

describe('storyLinks', () => {
  it('links a changed symbol to another through unchanged code, with the unchanged symbols as via', () => {
    expect(
      linksOf(build({ changed: ['a', 'c'], edges: ['a -> b @2:2', 'b -> c @5:2'] }), 'a'),
    ).toEqual(['c (via b)']);
  });

  it('prefers a direct link to a path through unchanged code', () => {
    const links = build({
      changed: ['a', 'c'],
      edges: ['a -> b @2:2', 'b -> c @5:2', 'a -> c @3:2'],
    });

    expect(linksOf(links, 'a')).toEqual(['c']);
  });

  it('of two paths of equal length, takes the one whose first hop sits earlier', () => {
    const links = build({
      changed: ['a', 'c'],
      edges: ['a -> b2 @2:2', 'a -> b1 @3:2', 'b1 -> c @7:2', 'b2 -> c @9:2'],
    });

    expect(linksOf(links, 'a')).toEqual(['c (via b2)']);
  });

  it('at one shared position, decides between paths by the hop target key, not by later positions', () => {
    const links = build({
      changed: ['a', 'c'],
      edges: ['a -> b1 @2:2', 'a -> b2 @2:2', 'b1 -> c @9:2', 'b2 -> c @4:2'],
    });

    expect(linksOf(links, 'a')).toEqual(['c (via b1)']);
  });

  it('orders a direct link before a via link that shares its first hop', () => {
    const links = build({
      changed: ['a', 'c', 'd'],
      edges: ['a -> d @2:2', 'a -> b @2:2', 'b -> c @5:2'],
    });

    expect(linksOf(links, 'a')).toEqual(['d', 'c (via b)']);
  });

  it('orders children by call position, base-only after head, unpositioned last in declaration order', () => {
    const links = build({
      changed: ['a', 'late', 'early', 'removed', 'templateZ', 'templateA'],
      edges: [
        'a -> early @2:2',
        'a -> late @4:2',
        'a -> removed @1:2 base',
        'a -> templateA',
        'a -> templateZ',
      ],
    });

    expect(linksOf(links, 'a')).toEqual(['early', 'late', 'removed', 'templateZ', 'templateA']);
  });

  it('stops at an unchanged cycle', () => {
    expect(
      linksOf(
        build({ changed: ['a', 'c'], edges: ['a -> b @2:2', 'b -> b2 @3:2', 'b2 -> b @4:2'] }),
        'a',
      ),
    ).toEqual([]);
  });

  it('ignores a path back to the symbol itself', () => {
    expect(linksOf(build({ changed: ['a'], edges: ['a -> b @2:2', 'b -> a @5:2'] }), 'a')).toEqual(
      [],
    );
  });

  it('links through every resolved edge kind', () => {
    expect(
      linksOf(build({ changed: ['a', 'T'], edges: ['a -> T @1:20 type-usage'] }), 'a'),
    ).toEqual(['T']);
  });

  it('holds one node per symbol, with its changes in order, and orders nodes by declaration', () => {
    const links = build({
      changed: [
        { name: 'src/z.ts#first', line: 1 },
        { name: 'src/a.ts#second', line: 9 },
        { name: 'src/a.ts#third', line: 9, column: 4 },
        { name: 'src/a.ts#fourth', line: 12, changes: [ChangeKind.removed, ChangeKind.added] },
      ],
    });

    expect(links.order.map((key) => nameOf(links.nodes.get(key)?.symbol ?? symbolOf('?')))).toEqual(
      ['src/a.ts#second', 'src/a.ts#third', 'src/a.ts#fourth', 'src/z.ts#first'],
    );
    expect(links.nodes.get(symbolIdToKey(symbolOf('src/a.ts#fourth')))?.changes).toEqual([3, 4]);
  });

  it('gives the same links whatever the order of the edge lists', () => {
    const spec: StoryGraphSpec = {
      changed: ['a', 'c', 'd'],
      edges: [
        'a -> b1 @2:2',
        'a -> b2 @2:2',
        'b1 -> c @9:2',
        'b2 -> c @4:2',
        'b2 -> d',
        'a -> d @6:0',
      ],
    };
    const { changes, graph } = storyGraph(spec);
    const forward = storyLinks(changes, graph);
    const reversed = storyLinks(changes, reversedEdges(graph));

    expect([...reversed.links]).toEqual([...forward.links]);
    expect(reversed.order).toEqual(forward.order);
  });
});
