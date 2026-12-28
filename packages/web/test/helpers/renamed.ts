import type { ReviewPackage } from '@diffthread/core/types';

/** With another name for one piece of code, in its file still. */
export function renamed(reviewPackage: ReviewPackage, from: string, to: string): ReviewPackage {
  const text = JSON.stringify(reviewPackage);

  return JSON.parse(
    text.replaceAll(JSON.stringify(from), () => JSON.stringify(to)),
  ) as ReviewPackage;
}
