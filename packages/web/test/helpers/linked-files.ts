import type { ReviewPackage } from '@diffthread/core/types';
import { codeAt, linked } from './made-up-change.js';
import { fullStep, modified, packageOf, story, unchanged } from './review-package.js';

/**
 * For `a` the file `src/a.ts` with `a/a1` and `a/a2`, which use each other, so that each file has a
 * box of its own. A link through `x/x` runs through unchanged code without a card.
 */
export function linkedFiles(files: readonly string[], ...between: string[]): ReviewPackage {
  const [first = 'a/a1', ...rest] = files.flatMap((file) => [
    `${file}/${file}1`,
    `${file}/${file}2`,
  ]);

  return packageOf({
    stories: [
      story(modified(codeAt(first)), ...rest.map((name) => fullStep(modified(codeAt(name)), 1))),
    ],
    edgeUses: linked(
      ...files.flatMap((file) => [
        `${file}/${file}1 > ${file}/${file}2`,
        `${file}/${file}2 > ${file}/${file}1`,
      ]),
      ...between,
    ),
    context: { symbols: [unchanged(codeAt('x/x'), 1)], edges: [], frontier: [] },
  });
}
