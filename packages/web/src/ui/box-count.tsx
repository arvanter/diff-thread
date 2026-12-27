import type { JSX, ReactNode } from 'react';
import styles from './box-count.module.css';

interface BoxCountProps {
  children: ReactNode;
  /** The title of the box points to it, because it is read out with that. */
  id: string;
}

export const BoxCount = ({ children, id }: BoxCountProps): JSX.Element => (
  <p id={id} className={styles.count}>
    {children}
  </p>
);
