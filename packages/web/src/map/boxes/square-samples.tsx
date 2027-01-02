import type { JSX } from 'react';
import { Square } from './square.js';
import { placeSquares, getRowWidth } from './squares.js';
import styles from './square-samples.module.css';

const LOOKS = [
  { isReviewed: false, hasWarning: false },
  { isReviewed: true, hasWarning: false },
  { isReviewed: false, hasWarning: true },
  { isReviewed: true, hasWarning: true },
];

const width = getRowWidth(LOOKS.length);
const [first, ...others] = placeSquares(LOOKS.length, { width, below: 0, atEnd: 0 });

/** Each look that a square can have, for the legend. */
export const SquareSamples = (): JSX.Element => (
  <span className={styles.samples} style={{ width, height: first?.height }}>
    {[first, ...others].map((place, index) => {
      const look = LOOKS[index];

      return place && first && look ? (
        <Square
          key={index}
          place={{ ...place, x: place.x - first.x, y: 0 }}
          isPicked={false}
          {...look}
        />
      ) : null;
    })}
  </span>
);
