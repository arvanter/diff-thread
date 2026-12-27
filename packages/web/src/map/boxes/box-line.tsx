import type { JSX } from 'react';
import { shapeOf, type DrawnLine } from './line-shape.js';
import styles from './box-line.module.css';

interface BoxLineProps extends DrawnLine {
  /** Only the old code had its links. */
  isOldUse: boolean;
  /** All its links run through unchanged code without a card. */
  isThrough: boolean;
}

export const BoxLine = ({ isOldUse, isThrough, ...drawn }: BoxLineProps): JSX.Element => {
  const { line, heads, dots } = shapeOf(drawn);

  return (
    <g data-width={drawn.width} data-old-use={isOldUse} data-is-through={isThrough}>
      <path className={styles.line} d={line} />
      {heads === '' ? null : <path className={styles.end} d={heads} />}
      {dots === '' ? null : <path className={styles.end} d={dots} />}
    </g>
  );
};
