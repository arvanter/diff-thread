import type { JSX } from 'react';
import { LinkWay } from '../../model/link-way.js';
import styles from './line-end.module.css';

/** On the edge of a lit file or card itself, because its line ends at the box around it. */
export const LineEnd = ({ way }: { way: LinkWay }): JSX.Element => (
  <>
    {way === LinkWay.out ? null : (
      <span aria-hidden="true" className={styles.end} data-line-end="dot" />
    )}
    {way === LinkWay.in ? null : (
      <span aria-hidden="true" className={styles.end} data-line-end="arrowhead" />
    )}
  </>
);
