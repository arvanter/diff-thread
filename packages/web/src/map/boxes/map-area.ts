import type { Box } from '../layout.js';
import type { BoxLine } from './box-lines.js';

export interface BoxesAndLines {
  boxes: readonly Box[];
  lines: readonly Pick<BoxLine, 'points'>[];
}

function endsOf(places: readonly number[]): readonly [least: number, most: number] {
  return places.reduce<readonly [number, number]>(
    ([least, most], place) => [Math.min(least, place), Math.max(most, place)],
    [0, 0],
  );
}

/** Around everything, with the place 0, 0 always in it. */
export function areaOf({ boxes, lines }: BoxesAndLines): Box {
  const places = [
    ...boxes.flatMap(({ x, y, width, height }) => [
      { x, y },
      { x: x + width, y: y + height },
    ]),
    ...lines.flatMap(({ points }) => points),
  ];
  const [left, right] = endsOf(places.map(({ x }) => x));
  const [top, bottom] = endsOf(places.map(({ y }) => y));

  return { x: left, y: top, width: right - left, height: bottom - top };
}
