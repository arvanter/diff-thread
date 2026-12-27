import type { ComponentProps, CSSProperties, JSX } from 'react';
import { BoxLine, drawnWidth } from '../boxes/box-line.js';
import { shapeOf } from '../boxes/line-shape.js';
import type { Box } from '../layout.js';
import styles from './pointed-line.module.css';

interface PointedLineProps extends Omit<ComponentProps<typeof BoxLine>, 'isPointed'> {
  /** Of the keyboard, and else it is the mouse. */
  hasFocus: boolean;
}

/** Drawn above all other lines, because a line can’t be stronger than its own layer. */
export const PointedLine = ({ hasFocus, ...line }: PointedLineProps): JSX.Element => {
  const width = drawnWidth(line.width, line.look, true);
  const { line: path } = shapeOf({ ...line, width });

  return (
    <g
      data-stands-out={hasFocus ? 'focus' : 'mouse'}
      style={{ '--line-width': `var(--stroke-${width})` } as CSSProperties}
    >
      {hasFocus ? (
        <>
          <path className={styles.sides} d={path} />
          <path className={styles.gap} d={path} />
        </>
      ) : (
        <path className={styles.band} d={path} />
      )}
      <BoxLine {...line} isPointed />
    </g>
  );
};

/** Above the boxes, for one at an end of the line. */
export const FrameAtLineEnd = ({ x, y, width, height }: Box): JSX.Element => (
  <div
    aria-hidden="true"
    className={styles.frame}
    data-at-line-end
    style={{ left: x, top: y, width, height }}
  />
);
