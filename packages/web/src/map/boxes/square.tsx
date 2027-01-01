import type { JSX } from 'react';
import type { Box } from '../layout.js';
import styles from './square.module.css';

interface SquareProps {
  /** From the inside of the frame around it. */
  place: Box;
  isReviewed: boolean;
  hasWarning: boolean;
  isPicked: boolean;
}

/** Stands for one card of a closed file. */
export const Square = ({
  place: { x, y, width, height },
  isReviewed,
  hasWarning,
  isPicked,
}: SquareProps): JSX.Element => (
  <span
    className={styles.square}
    style={{ left: x, top: y, width, height }}
    data-is-reviewed={isReviewed}
    data-has-warning={hasWarning}
    data-is-picked={isPicked}
  >
    {hasWarning ? (
      <svg aria-hidden="true" viewBox="0 0 7 7" className={styles.dot}>
        <circle cx="3.5" cy="3.5" />
      </svg>
    ) : null}
  </span>
);
