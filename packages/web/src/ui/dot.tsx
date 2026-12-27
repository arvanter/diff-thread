import type { JSX } from 'react';
import type { ChangedLines } from '../model/changed-lines.js';
import styles from './dot.module.css';

export const LARGEST_SMALL_DOT = 28;

const SMALLEST = 12;
const LARGE = { largest: 48, growth: 4 };
const SMALL = { largest: LARGEST_SMALL_DOT, growth: 2 };

interface DotProps {
  lines: ChangedLines;
  isWarned?: boolean;
  /** For the cards of the map, which have less room. */
  isSmall?: boolean;
}

export const Dot = ({ lines, isWarned = false, isSmall = false }: DotProps): JSX.Element => {
  const { largest, growth } = isSmall ? SMALL : LARGE;
  const size = Math.min(largest, SMALLEST + growth * Math.sqrt(lines.added + lines.removed));

  return (
    <span
      aria-hidden="true"
      className={styles.dot}
      data-is-warned={isWarned}
      style={{ width: size, height: size }}
    />
  );
};
