import type { JSX } from 'react';
import { brokenWords, type PlacedWords } from './line-words.js';
import styles from './line-label.module.css';

export const LineLabel = ({
  parts,
  isInRow,
  isBroken = false,
  isSmall = false,
  x,
  y,
  width,
  height,
}: PlacedWords): JSX.Element => (
  <div
    className={styles.label}
    data-is-in-row={isInRow}
    data-is-broken={isBroken}
    data-is-small={isSmall}
    style={{ left: x, top: y, width, height }}
    aria-hidden
  >
    {parts.map(({ text, way }) => {
      const [word, number] = brokenWords(text);

      return (
        <span key={way} className={styles.part} data-way={way}>
          <span>{word}</span> <span>{number}</span>
        </span>
      );
    })}
  </div>
);
