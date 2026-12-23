import { describe, expect, it } from 'vitest';
import { findCircles, type Circle, type Link } from '../src/pipeline/circles.js';
import { compareCodePoints } from '../src/util/index.js';
import { nextRandom } from './helpers/next-random.js';

interface CircleSpec {
  /** Changed symbols, in the order the stories show them. */
  shown: readonly string[];
  /** `from -> to`. */
  links: readonly string[];
  /** The order that breaks ties; by name when absent. */
  compareKeys?: (left: string, right: string) => number;
}

function linkOf(text: string): Link {
  const [from = '', to = ''] = text.split(' -> ');

  return { from, to };
}

function describeCircle({ from, to, path }: Circle): string {
  return `${from} -> ${to}: ${path.join(' ')}`;
}

function circlesOf({ shown, links, compareKeys = compareCodePoints }: CircleSpec): string[] {
  return findCircles({ links: links.map(linkOf), shown, compareKeys })
    .map(describeCircle)
    .sort(compareCodePoints);
}

describe('findCircles: what closes a circle', () => {
  it('lists two symbols that link to each other once, with the closing link and the full path', () => {
    expect(circlesOf({ shown: ['a', 'b'], links: ['a -> b', 'b -> a'] })).toEqual([
      'b -> a: a b a',
    ]);
  });

  it('closes a circle at the symbol the stories show first, not the first by key', () => {
    expect(circlesOf({ shown: ['b', 'a'], links: ['a -> b', 'b -> a'] })).toEqual([
      'a -> b: b a b',
    ]);
  });

  it('follows a circle through symbols that did not change', () => {
    expect(circlesOf({ shown: ['a'], links: ['a -> u', 'u -> v', 'v -> a'] })).toEqual([
      'v -> a: a u v a',
    ]);
  });

  it('finds a changed symbol’s circle next to one that only unchanged symbols form', () => {
    expect(
      circlesOf({
        shown: ['start', 'visitCall'],
        links: [
          'start -> visit',
          'visit -> visitCall',
          'visit -> visitEach',
          'visitCall -> visitEach',
          'visitEach -> visit',
        ],
      }),
    ).toEqual(['visit -> visitCall: visitCall visitEach visit visitCall']);
  });

  it('lists one circle for each link that leads back to the same symbol', () => {
    expect(
      circlesOf({ shown: ['a', 'b', 'c'], links: ['a -> b', 'a -> c', 'b -> a', 'c -> a'] }),
    ).toEqual(['b -> a: a b a', 'c -> a: a c a']);
  });

  it('lists each of two circles that share a symbol', () => {
    expect(
      circlesOf({ shown: ['a', 'b', 'c'], links: ['a -> b', 'b -> a', 'b -> c', 'c -> b'] }),
    ).toEqual(['b -> a: a b a', 'c -> b: b c b']);
  });

  it.each([
    ['a symbol that links to itself', { shown: ['a'], links: ['a -> a'] }],
    ['a circle no changed symbol is in', { shown: ['a'], links: ['a -> u', 'u -> v', 'v -> u'] }],
    ['two ways to one symbol', { shown: ['a'], links: ['a -> b', 'a -> c', 'b -> d', 'c -> d'] }],
  ])('lists nothing for %s', (_, spec) => {
    expect(circlesOf(spec)).toEqual([]);
  });
});

describe('findCircles: the path', () => {
  it('is the shortest way round, not the first one walked', () => {
    expect(circlesOf({ shown: ['a'], links: ['a -> b', 'b -> z', 'a -> z', 'z -> a'] })).toEqual([
      'z -> a: a z a',
    ]);
  });

  it('takes the first symbol in the given order where two shortest paths split', () => {
    const spec = { shown: ['a'], links: ['a -> y', 'a -> x', 'y -> z', 'x -> z', 'z -> a'] };

    expect(circlesOf(spec)).toEqual(['z -> a: a x z a']);
    expect(
      circlesOf({ ...spec, compareKeys: (left, right) => compareCodePoints(right, left) }),
    ).toEqual(['z -> a: a y z a']);
  });

  it('lets the split decide, not the symbols after it', () => {
    expect(
      circlesOf({
        shown: ['a'],
        links: ['a -> y', 'a -> x', 'y -> m', 'x -> n', 'm -> z', 'n -> z', 'z -> a'],
      }),
    ).toEqual(['z -> a: a x n z a']);
  });

  it('decides a split past the first symbol the same way', () => {
    expect(
      circlesOf({
        shown: ['a'],
        links: ['a -> m', 'm -> y', 'm -> x', 'y -> z', 'x -> z', 'z -> a'],
      }),
    ).toEqual(['z -> a: a m x z a']);
  });

  it('goes by name where the given order leaves two symbols equal, whatever the order of the links', () => {
    const links = ['a -> x', 'a -> y', 'x -> z', 'y -> z', 'z -> a'];
    const compareKeys = (): number => 0;
    const circles = ['z -> a: a x z a'];

    expect(circlesOf({ shown: ['a'], links, compareKeys })).toEqual(circles);
    expect(circlesOf({ shown: ['a'], links: [...links].reverse(), compareKeys })).toEqual(circles);
  });

  it('stays clear of symbols shown earlier, so no circle is listed twice', () => {
    expect(
      circlesOf({
        shown: ['p', 's'],
        links: ['p -> x', 'x -> s', 's -> p', 's -> u', 'u -> v', 'v -> x'],
      }),
    ).toEqual(['s -> p: p x s p', 'x -> s: s u v x s']);
  });
});

function generatedSpec(seed: number): CircleSpec {
  const random = nextRandom(seed);
  const pick = (count: number): number => Math.floor(random() * count);
  const names = Array.from({ length: 2 + pick(5) }, (_, index) => `n${String(index)}`);
  const nameAt = (index: number): string => names[index] ?? 'n0';
  const links = Array.from(
    { length: 1 + pick(names.length * 3) },
    () => `${nameAt(pick(names.length))} -> ${nameAt(pick(names.length))}`,
  );
  const shown = names
    .filter(() => random() < 0.6)
    .map((name) => ({ name, rank: random() }))
    .sort((left, right) => left.rank - right.rank)
    .map(({ name }) => name);

  return { shown, links };
}

function routes(links: readonly Link[], from: string, to: string): string[][] {
  const walk = (path: readonly string[]): string[][] => {
    const last = path.at(-1) ?? from;

    if (last === to) {
      return [[...path]];
    }

    return links
      .filter((link) => link.from === last && !path.includes(link.to))
      .flatMap((link) => walk([...path, link.to]));
  };

  return walk([from]);
}

function compareRoutes(left: readonly string[], right: readonly string[]): number {
  const split = left.findIndex((name, index) => name !== right[index]);

  return left.length - right.length || compareCodePoints(left[split] ?? '', right[split] ?? '');
}

/** Every simple circle, found by trying every route; each closes at its first shown member. */
function circlesByTryingEveryRoute({ shown, links }: CircleSpec): string[] {
  const parsed = links.map(linkOf).filter((link) => link.from !== link.to);
  const closing = new Set(parsed.map(({ from, to }) => `${from} -> ${to}`));

  return [...closing]
    .flatMap((text) => {
      const { from, to } = linkOf(text);
      const [shortest] = routes(parsed, to, from)
        .filter((route) => shown.find((name) => route.includes(name)) === to)
        .sort(compareRoutes);

      return shortest === undefined ? [] : [describeCircle({ from, to, path: [...shortest, to] })];
    })
    .sort(compareCodePoints);
}

describe('findCircles: against every route', () => {
  it('lists exactly the circles a brute-force search finds, whatever the order of the links', () => {
    let circles = 0;

    for (let seed = 1; seed <= 1000; seed += 1) {
      const spec = generatedSpec(seed);
      const found = circlesOf(spec);

      expect(found, `seed ${String(seed)}`).toEqual(circlesByTryingEveryRoute(spec));
      expect(circlesOf({ ...spec, links: [...spec.links].reverse() })).toEqual(found);
      circles += found.length;
    }

    expect(circles).toBeGreaterThan(500);
  });
});
