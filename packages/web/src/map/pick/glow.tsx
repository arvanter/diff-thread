import type { JSX } from 'react';
import type { Frame } from './frame.js';
import styles from './glow.module.css';

export const Glow = ({ frame: { place, kind } }: { frame: Frame }): JSX.Element => (
  <div
    aria-hidden="true"
    className={styles.glow}
    data-around={kind}
    style={{ left: place.x, top: place.y, width: place.width, height: place.height }}
  />
);
