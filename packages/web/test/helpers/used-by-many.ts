import type { ReviewPackage } from '@diffthread/core/types';
import { codeAt, linked } from './made-up-change.js';
import { fullStep, hunkOf, modified, packageOf, story } from './review-package.js';

function changed(name: string): ReturnType<typeof modified> {
  const symbol = codeAt(name);

  return modified(symbol, hunkOf(symbol.filePath, 1, 1));
}

/**
 * One small file that so many pairs of files use, `page0.ts` with `parts0.ts` and so on. Each pair
 * has a box of its own. From some number of pairs on, the edges of the small box have no room left
 * for all their lines, so that some run behind other boxes.
 */
export function usedByMany(pairs = 40): ReviewPackage {
  const numbers = Array.from({ length: pairs }, (_, index) => String(index));
  const names = numbers.flatMap((n) => [
    `page${n}/page${n}A`,
    `page${n}/page${n}B`,
    `parts${n}/parts${n}A`,
    `parts${n}/parts${n}B`,
  ]);

  return packageOf({
    stories: [
      story(changed('settings/settings'), ...names.map((name) => fullStep(changed(name), 1))),
    ],
    edgeUses: linked(
      ...numbers.flatMap((n) => [
        `page${n}/page${n}A > settings/settings`,
        `page${n}/page${n}A > parts${n}/parts${n}A`,
        `page${n}/page${n}A > parts${n}/parts${n}B`,
        `page${n}/page${n}B > parts${n}/parts${n}A`,
        `page${n}/page${n}B > parts${n}/parts${n}B`,
      ]),
    ),
  });
}
