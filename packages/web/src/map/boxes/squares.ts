import { SPACE, TEXT } from '../../ui/values.js';
import type { Box } from '../layout.js';

const SQUARE = 9;
const STEP = SQUARE + SPACE.hair;
const MOST_BESIDE_NAME = 5;
const FILE_SIDE = SPACE.near;
const BESIDE_NAME = SPACE.tight + Math.ceil((TEXT.label.line - SQUARE) / 2);

export interface RoomForSquares {
  /** Of the file. */
  width: number;
  /** Where the first row starts that is not beside the name. */
  below: number;
  /** What stands after them in the row of the name. */
  atEnd: number;
}

export const getRowWidth = (count: number): number => count * STEP - SPACE.hair;

function countMostInRow(width: number): number {
  return Math.max(1, Math.floor((width - 2 * FILE_SIDE + SPACE.hair) / STEP));
}

/** None for more than stand there. */
export function getWidthBesideName(count: number): number {
  return count === 0 || count > MOST_BESIDE_NAME ? 0 : getRowWidth(count);
}

/** So much higher is a file for the rows that are not beside its name. */
export function getHeightBelowName(count: number, width: number): number {
  return count > MOST_BESIDE_NAME ? Math.ceil(count / countMostInRow(width)) * STEP : 0;
}

/** From the corner of their file. */
export function placeSquares(count: number, { width, below, atEnd }: RoomForSquares): Box[] {
  const isBesideName = count <= MOST_BESIDE_NAME;
  const inRow = isBesideName ? MOST_BESIDE_NAME : countMostInRow(width);
  const left = isBesideName ? width - FILE_SIDE - atEnd - getRowWidth(count) : FILE_SIDE;
  const top = isBesideName ? BESIDE_NAME : below;

  return Array.from({ length: count }, (_, index) => ({
    x: left + (index % inRow) * STEP,
    y: top + Math.floor(index / inRow) * STEP,
    width: SQUARE,
    height: SQUARE,
  }));
}
