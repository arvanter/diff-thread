import type { JSX } from 'react';
import type { ChangedLines } from './model/changed-lines.js';

const SMALLEST = 12;
const LARGEST = 48;
const GROWTH = 4;

interface DotProps {
  lines: ChangedLines;
  isWarned?: boolean;
}

export const Dot = ({ lines, isWarned = false }: DotProps): JSX.Element => {
  const size = Math.min(LARGEST, SMALLEST + GROWTH * Math.sqrt(lines.added + lines.removed));

  return (
    <span
      aria-hidden="true"
      className={isWarned ? 'dot dot-warned' : 'dot'}
      style={{ width: size, height: size }}
    />
  );
};
