import type { Size } from '../card-text.js';
import { ROOM } from './arrangement-cost.js';
import { readableSize } from './readable-size.js';

interface BoxToOpen {
  /** At least so much of it is covered by its files. */
  areaOfFiles: number;
  /** Works it out. */
  sizeOf: () => Size;
}

const areaOf = ({ width, height }: Size): number => width * height;

function fitsIn(largest: Size, { width, height }: Size): boolean {
  return width <= largest.width && height <= largest.height;
}

/**
 * Whether every card can be read at once when all boxes are open. Nothing on the map lies on top of
 * something else, so what is too large in sum needs no map to be worked out, and the files count
 * for a box until that is. Without a `room` it is the one that boxes are arranged for.
 */
export function startsOpen(
  boxes: readonly BoxToOpen[],
  sizeOfMap: () => Size,
  room: Size = ROOM,
): boolean {
  const largest = readableSize(room);
  const most = areaOf(largest);
  let area = boxes.reduce((sum, { areaOfFiles }) => sum + areaOfFiles, 0);

  if (area > most) {
    return false;
  }

  for (const { areaOfFiles, sizeOf } of boxes) {
    const size = sizeOf();

    area += areaOf(size) - areaOfFiles;

    if (!fitsIn(largest, size) || area > most) {
      return false;
    }
  }

  return fitsIn(largest, sizeOfMap());
}
