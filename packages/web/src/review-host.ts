import type { ReviewPackage } from '@diffthread/core/types';

/** What the page needs from the program that shows it. */
export interface ReviewHost {
  /** Rejects with a `NoAnswerError` when nothing answers, and with any other error for a broken answer. */
  loadPackage: () => Promise<ReviewPackage>;
}

export class NoAnswerError extends Error {
  override name = 'NoAnswerError';
}
