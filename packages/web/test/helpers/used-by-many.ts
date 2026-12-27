import type { ReviewPackage } from '@diffthread/core/types';
import { codeAt, linked } from './made-up-change.js';
import { fullStep, hunkOf, modified, packageOf, story } from './review-package.js';

function changed(name: string): ReturnType<typeof modified> {
  const symbol = codeAt(name);

  return modified(symbol, hunkOf(symbol.filePath, 1, 1));
}

const SMALL_FILE = ['', 'B', 'C', 'D', 'E'].map((end) => `settings/settings${end}`);

/**
 * One small file that very many pairs of files use, `page0.ts` with `parts0.ts` and so on. It and
 * each pair have a box of their own. From some number of boxes on, the edges of the small one have
 * no room left for all its lines, so that some run behind other boxes.
 */
export function usedByMany(boxes = 40): ReviewPackage {
  const numbers = Array.from({ length: boxes - 1 }, (_, index) => String(index));
  const names = numbers.flatMap((n) => [
    `page${n}/page${n}A`,
    `page${n}/page${n}B`,
    `parts${n}/parts${n}A`,
    `parts${n}/parts${n}B`,
  ]);
  const [first = '', ...others] = SMALL_FILE;

  return packageOf({
    stories: [
      story(changed(first), ...[...others, ...names].map((name) => fullStep(changed(name), 1))),
    ],
    edgeUses: linked(
      ...SMALL_FILE.flatMap((from) =>
        SMALL_FILE.filter((to) => to !== from).map((to) => `${from} > ${to}`),
      ),
      ...numbers.flatMap((n) => [
        `page${n}/page${n}A > ${first}`,
        `page${n}/page${n}A > parts${n}/parts${n}A`,
        `page${n}/page${n}A > parts${n}/parts${n}B`,
        `page${n}/page${n}B > parts${n}/parts${n}A`,
        `page${n}/page${n}B > parts${n}/parts${n}B`,
      ]),
    ),
  });
}
