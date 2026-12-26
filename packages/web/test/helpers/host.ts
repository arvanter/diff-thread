import type { ReviewPackage } from '@diffthread/core/types';
import { OpenAnswer, type ReviewHost } from '../../src/host/review-host.js';

/** Gives this package, knows nothing of the files on disk, and opens every one it is asked for. */
export function hostWith(
  loadPackage: ReviewHost['loadPackage'],
  rest: Partial<ReviewHost> = {},
): ReviewHost {
  return {
    loadPackage,
    lookAtFiles: async () => Promise.resolve([]),
    openInEditor: async () => Promise.resolve(OpenAnswer.opened),
    ...rest,
  };
}

export function hostOf(reviewPackage: ReviewPackage, rest: Partial<ReviewHost> = {}): ReviewHost {
  return hostWith(async () => Promise.resolve(reviewPackage), rest);
}
