import type { JSX, ReactNode } from 'react';
import type { LinkWay } from '../../model/link-way.js';
import { LineWidth, nextWider, shapeOf, type DrawnLine } from './line-shape.js';
import styles from './box-line.module.css';

export const LineState = {
  /** It has a link of what is picked. */
  lit: 'lit',
  /** It has none, but one that is linked with the pick through other code. */
  further: 'further',
  dimmed: 'dimmed',
  picked: 'picked',
} as const;

export type LineLook =
  | { state: typeof LineState.lit | typeof LineState.further; way: LinkWay }
  | { state: typeof LineState.dimmed | typeof LineState.picked };

interface BoxLineProps extends DrawnLine {
  /** For the number of its links, and of a lit line for those that are lit. The look can draw it in another one. */
  width: LineWidth;
  /** Only the old code had its links. */
  isOldUse: boolean;
  /** All its links run through unchanged code without a card. */
  isThrough: boolean;
  /** None while nothing is picked. */
  look?: LineLook;
  /** Whether it is the one with the mouse or with the focus, which stands out. */
  isPointed?: boolean;
}

export function drawnWidth(
  width: LineWidth,
  look: LineLook | undefined,
  isPointed = false,
): LineWidth {
  if (isPointed) {
    return nextWider(width);
  }

  switch (look?.state) {
    case LineState.lit:
    case LineState.picked:
      return nextWider(width);
    case LineState.further:
      return LineWidth.link;
    default:
      return width;
  }
}

export const BoxLine = ({
  isOldUse,
  isThrough,
  look,
  isPointed,
  ...links
}: BoxLineProps): JSX.Element => {
  const width = drawnWidth(links.width, look, isPointed);
  const { line, heads, dots } = shapeOf({ ...links, width });

  return (
    <g
      data-width={width}
      data-old-use={isOldUse}
      data-is-through={isThrough}
      data-lit={look && 'way' in look ? look.way : undefined}
      data-is-further={look?.state === LineState.further}
      data-is-dimmed={look?.state === LineState.dimmed}
      data-is-picked={look?.state === LineState.picked}
      data-is-pointed={isPointed}
    >
      <path className={styles.line} d={line} />
      {heads === '' ? null : <path className={styles.end} d={heads} />}
      {dots === '' ? null : <path className={styles.end} d={dots} />}
    </g>
  );
};

export const LineStrength = {
  faint: 'faint',
  further: 'further',
  full: 'full',
} as const;

export type LineStrength = (typeof LineStrength)[keyof typeof LineStrength];

interface LineLayerProps {
  strength: LineStrength;
  children: ReactNode;
}

/** All lines of one strength, so that they get no stronger where they lie on each other. */
export const LineLayer = ({ strength, children }: LineLayerProps): JSX.Element => (
  <g className={styles.layer} data-strength={strength}>
    {children}
  </g>
);
