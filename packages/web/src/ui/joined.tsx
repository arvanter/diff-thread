import type { JSX, ReactNode } from 'react';
import styles from './joined.module.css';

interface JoinedProps {
  /** Of what its buttons are for, when nothing beside them says it. */
  name?: string;
  /** Buttons, side by side in one frame. */
  children: ReactNode;
}

export const Joined = ({ name, children }: JoinedProps): JSX.Element => (
  <div
    {...(name === undefined ? {} : { role: 'group', 'aria-label': name })}
    className={styles.joined}
  >
    {children}
  </div>
);
