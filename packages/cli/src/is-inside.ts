import path from 'node:path';

/** Compares names only: links have to be followed before. A folder is inside itself. */
export function isInside(folder: string, place: string): boolean {
  const way = path.relative(folder, place);

  return !path.isAbsolute(way) && way.split(path.sep)[0] !== '..';
}
