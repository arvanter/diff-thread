import type { JSX } from 'react';
import type { PlacedWords } from './line-words.js';
import styles from './line-label.module.css';

export const LineLabel = ({ parts, isInRow, x, y, width, height }: PlacedWords): JSX.Element => (
  <div
    className={styles.label}
    data-is-in-row={isInRow}
    style={{ left: x, top: y, width, height }}
    aria-hidden
  >
    {parts.map(({ text, way }) => (
      <span key={way} className={styles.part} data-way={way}>
        {text}
      </span>
    ))}
  </div>
);
