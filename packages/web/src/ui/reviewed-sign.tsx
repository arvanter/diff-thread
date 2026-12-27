import type { JSX } from 'react';
import styles from './reviewed-sign.module.css';

interface ReviewedSignProps {
  /** Over the top left edge of a card, counted from inside the card's padding. */
  isOnCorner?: boolean;
}

/** Goes with the word, for a reader who doesn't see it. */
export const ReviewedSign = ({ isOnCorner }: ReviewedSignProps): JSX.Element => (
  <span aria-hidden="true" className={styles.sign} data-is-on-corner={isOnCorner}>
    ✓
  </span>
);
