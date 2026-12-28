import type { JSX } from 'react';
import { NO_LINES } from '../../model/changed-lines.js';
import { numberInWords } from '../../text/amounts.js';
import { Dot } from '../../ui/dot.js';
import styles from './warning-count.module.css';

interface WarningCountProps {
  /** How many cards have a warning. */
  count: number;
  isNumberShown: boolean;
}

/** The ring of a card, a file or a box, which is as large for one line as for many. */
export const WarningCount = ({ count, isNumberShown }: WarningCountProps): JSX.Element | null =>
  count === 0 ? null : (
    <span className={styles.warnings}>
      {isNumberShown ? <span className={styles.number}>{numberInWords(count)}</span> : null}
      <Dot lines={NO_LINES} isWarned />
    </span>
  );
