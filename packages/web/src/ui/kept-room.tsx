import type { JSX, ReactNode } from 'react';
import styles from './kept-room.module.css';

interface KeptRoomProps {
  /** The longest words that can stand there. */
  longest: string;
  children: ReactNode;
}

/** As wide with all of its words, so that nothing beside it moves. */
export const KeptRoom = ({ longest, children }: KeptRoomProps): JSX.Element => (
  <span className={styles.room}>
    <span className={styles.shown}>{children}</span>
    <span aria-hidden="true" className={styles.longest}>
      {longest}
    </span>
  </span>
);
