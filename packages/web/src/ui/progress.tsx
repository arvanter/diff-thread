import type { JSX } from 'react';
import { formatCount } from '../text/amounts.js';
import type { ReviewedCount } from '../model/reviewed.js';
import { KeptRoom } from './kept-room.js';
import styles from './progress.module.css';

interface ProgressProps extends ReviewedCount {
  name: string;
}

export const Progress = ({ name, count, all }: ProgressProps): JSX.Element => (
  <div className={styles.progress}>
    <div
      role="progressbar"
      aria-label={name}
      aria-valuemin={0}
      aria-valuenow={count}
      aria-valuemax={all}
      aria-valuetext={formatCount({ count, all })}
      className={styles.bar}
    >
      <div className={styles.done} style={{ width: `${String((100 * count) / all)}%` }} />
    </div>
    <span aria-hidden="true">
      <KeptRoom longest={formatCount({ count: all, all })}>{formatCount({ count, all })}</KeptRoom>
    </span>
  </div>
);
