import type { Review } from '../model/review.js';
import { hasChangedCode } from '../model/set-aside.js';

export function whyNoStories({ setAside, unplaced }: Review): string {
  if (unplaced.length > 0) {
    return 'The changed code fits in no story.';
  }

  if (setAside.length === 0) {
    return 'No piece of code changed. There is nothing to review.';
  }

  return `${
    hasChangedCode(setAside) ? 'No story came out of this change.' : 'No piece of code changed.'
  } What did change is set aside.`;
}
