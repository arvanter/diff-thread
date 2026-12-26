import type { JSX } from 'react';

/** Goes with the word, for a reader who doesn't see it. */
export const ReviewedSign = (): JSX.Element => (
  <span aria-hidden="true" className="reviewed-sign">
    ✓
  </span>
);
