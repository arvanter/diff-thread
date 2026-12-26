import type { JSX } from 'react';
import type { ChangedLines } from '../model/changed-lines.js';

/** Short, for the eye: whoever shows it also gives the words for a screen reader. */
export const LineCounts = ({ lines: { added, removed } }: { lines: ChangedLines }): JSX.Element => (
  <span aria-hidden="true" className="line-counts">
    <span className="lines-added">+{added}</span> <span className="lines-removed">−{removed}</span>
  </span>
);
