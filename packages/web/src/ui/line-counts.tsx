import type { JSX } from 'react';
import type { ChangedLines } from '../model/changed-lines.js';
import styles from './line-counts.module.css';

/** Short, for the eye: whoever shows it also gives the words for a screen reader. */
export const LineCounts = ({ lines: { added, removed } }: { lines: ChangedLines }): JSX.Element => (
  <span aria-hidden="true" className={styles.counts}>
    <span className={styles.added}>+{added}</span>{' '}
    <span className={styles.removed}>−{removed}</span>
  </span>
);
