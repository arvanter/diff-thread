import type { Size } from '../card-text.js';
import { ROOM } from './arrangement-cost.js';
import { readableSize } from './readable-size.js';

const LARGEST = readableSize(ROOM);

interface BoxToOpen {
  /** At least so much of it is covered by its files. */
  areaOfFiles: number;
  /** Works it out. */
  sizeOf: () => Size;
}

const areaOf = ({ width, height }: Size): number => width * height;

function canBeRead({ width, height }: Size): boolean {
  return width <= LARGEST.width && height <= LARGEST.height;
}

/**
 * Whether every card can be read at once when all boxes are open. Nothing on the map lies on top of
 * something else, so what is too large in sum needs no map to be worked out, and the files count
 * for a box until that is.
 */
export function startsOpen(boxes: readonly BoxToOpen[], sizeOfMap: () => Size): boolean {
  const most = areaOf(LARGEST);
  let area = boxes.reduce((sum, { areaOfFiles }) => sum + areaOfFiles, 0);

  if (area > most) {
    return false;
  }

  for (const { areaOfFiles, sizeOf } of boxes) {
    const size = sizeOf();

    area += areaOf(size) - areaOfFiles;

    if (!canBeRead(size) || area > most) {
      return false;
    }
  }

  return canBeRead(sizeOfMap());
}
