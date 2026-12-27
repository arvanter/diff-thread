import type { ReviewPackage } from '@diffthread/core/types';
import { codeAt, linked } from './made-up-change.js';
import { fullStep, modified, packageOf, story, unchanged } from './review-package.js';

const PIECES = { p: 3, u: 3, o: 3, b: 5, t: 2, w: 3, d: 3, z: 3, n: 1 };

/** Each piece of a file uses all others in it, so that the file has a box of its own. */
function insideOf(names: readonly string[]): string[] {
  return names.flatMap((from) => names.filter((to) => to !== from).map((to) => `${from} > ${to}`));
}

/**
 * Around `src/p.ts`: `u` uses it, it used `o`, two pieces of `b` use it and it uses three others
 * there, and it uses `t` through unchanged code without a card. Further on, `w` uses `u`, and `o`
 * uses `d`. `z` uses `o` too, which isn't on the way, and `n` has no link.
 */
export function aroundAPick(): ReviewPackage {
  const files = Object.entries(PIECES).map(([file, count]) =>
    Array.from({ length: count }, (_, index) => `${file}/${file}${String(index + 1)}`),
  );
  const [first = 'p/p1', ...rest] = files.flat();

  return packageOf({
    stories: [
      story(modified(codeAt(first)), ...rest.map((name) => fullStep(modified(codeAt(name)), 1))),
    ],
    edgeUses: linked(
      ...files.flatMap(insideOf),
      'u/u1 > p/p1',
      'p/p1 - o/o1',
      'b/b1 > p/p1',
      'b/b2 > p/p2',
      'p/p1 > b/b3',
      'p/p2 > b/b4',
      'p/p3 > b/b5',
      'p/p2 > x/x',
      'x/x > t/t1',
      'w/w1 > u/u1',
      'o/o1 > d/d1',
      'z/z1 > o/o1',
    ),
    context: { symbols: [unchanged(codeAt('x/x'), 1)], edges: [], frontier: [] },
  });
}
