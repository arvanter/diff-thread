import type { JSX, ReactNode } from 'react';
import type { Size } from './card-text.js';
import { PathLineKind, type PathLine } from './path-ways.js';

const RING = 5;

function ringAt({ x, y }: { x: number; y: number }): string {
  const halfway = (across: number): string =>
    `a${String(RING)} ${String(RING)} 0 1 0 ${String(across)} 0`;

  return `M${String(x - RING)} ${String(y)}${halfway(2 * RING)}${halfway(-2 * RING)}`;
}

/** The lines of a path, those that only the old code had apart. */
export const LinesOfPath = ({ lines }: { lines: readonly PathLine[] }): JSX.Element => (
  <>
    {Object.values(PathLineKind).flatMap((kind) =>
      [true, false].map((isOldUse) => {
        const alike = lines.filter((line) => line.kind === kind && line.isOldUse === isOldUse);
        const rings = alike.flatMap(({ middle }) => (middle === undefined ? [] : ringAt(middle)));

        return alike.length === 0 ? null : (
          <g
            key={`${kind} ${String(isOldUse)}`}
            className="path-lines"
            data-kind={kind}
            data-old-use={isOldUse}
          >
            <path className="line" d={alike.map(({ line }) => line).join('')} />
            <path className="line-head" d={alike.map(({ head }) => head).join('')} />
            {rings.length === 0 ? null : <path className="line-ring" d={rings.join('')} />}
          </g>
        );
      }),
    )}
  </>
);

interface PathSvgProps {
  lines: readonly PathLine[];
  size: Size;
}

/** Comes before the boxes of the map. */
export const PathBehind = ({ lines, size: { width, height } }: PathSvgProps): JSX.Element => (
  <svg aria-hidden="true" className="path-svg" width={width} height={height}>
    <LinesOfPath lines={lines} />
  </svg>
);

interface PathOnTopProps extends PathSvgProps {
  /** What can be pressed over them. */
  children?: ReactNode;
}

/** Over the boxes of the map, and under their cards and texts. */
export const PathOnTop = ({
  lines,
  size: { width, height },
  children,
}: PathOnTopProps): JSX.Element => (
  <svg aria-hidden="true" className="path-svg path-on-top" width={width} height={height}>
    <LinesOfPath lines={lines} />
    {children}
  </svg>
);
