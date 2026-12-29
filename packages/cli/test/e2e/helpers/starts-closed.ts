import type { ReviewPackage } from '@diffthread/core/types';
import { fullStep, modified, symbolAt } from '../../../../web/test/helpers/review-package.js';

/** More than can be read at once when their box is open. */
const TOO_MANY = 150;

/**
 * The change with so many more cards in one of its files that it doesn't start with open boxes.
 * They have no links, so the map with closed boxes is the same but for that number, as long as the
 * file is in a box that comes first anyway, or in one with fewer files than those before it.
 */
export function startsClosed(change: ReviewPackage, filePath: string): ReviewPackage {
  const more = Array.from({ length: TOO_MANY }, (_, index) =>
    fullStep(modified(symbolAt(filePath, `more${String(index)}`)), 1),
  );
  const [first, ...rest] = change.walkthrough.stories;

  if (first === undefined) {
    throw new Error('There is no story to add to.');
  }

  return {
    ...change,
    walkthrough: {
      ...change.walkthrough,
      stories: [{ ...first, steps: [...first.steps, ...more] }, ...rest],
    },
  };
}
