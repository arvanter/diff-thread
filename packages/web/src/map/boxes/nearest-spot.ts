import type { Box } from '../layout.js';
import type { FileSpot } from '../map-state.js';
import { boxOfFiles, type PlacedSpot } from '../view.js';
import type { GroupLayout } from './group-layout.js';

export const Direction = {
  left: 'left',
  right: 'right',
  up: 'up',
  down: 'down',
} as const;

export type Direction = (typeof Direction)[keyof typeof Direction];

const { left, right, up, down } = Direction;

/** So that what is straight ahead wins over what is nearer, but further to the side. */
const TO_THE_SIDE = 2;

/** From the edge of one to the edge of the other. Below 0 the other begins before that edge. */
const ROOM: Readonly<Record<Direction, (from: Box, to: Box) => number>> = {
  [left]: (from, to) => from.x - (to.x + to.width),
  [right]: (from, to) => to.x - (from.x + from.width),
  [up]: (from, to) => from.y - (to.y + to.height),
  [down]: (from, to) => to.y - (from.y + from.height),
};

const SIDES: Readonly<Record<Direction, readonly Direction[]>> = {
  [left]: [up, down],
  [right]: [up, down],
  [up]: [left, right],
  [down]: [left, right],
};

function distanceTo(from: Box, to: Box, direction: Direction): number {
  const ahead = ROOM[direction](from, to);
  const aside = Math.max(0, ...SIDES[direction].map((side) => ROOM[side](from, to)));

  return ahead < 0 ? Infinity : ahead + TO_THE_SIDE * aside;
}

/** In the order in which Tab goes through them. A box counts as its title, because its files fill the rest. */
export function placesOn({ groups }: GroupLayout): PlacedSpot<FileSpot>[] {
  return groups
    .map(boxOfFiles)
    .flatMap(({ spot, title, inside }) => [{ spot, box: title }, ...inside]);
}

/** Of two as near it is the first. */
export function nearestSpot(
  layout: GroupLayout,
  { group, file }: FileSpot,
  direction: Direction,
): FileSpot | undefined {
  const places = placesOn(layout);
  const start = places.find(({ spot }) => spot.group === group && spot.file === file);

  if (start === undefined) {
    return undefined;
  }

  const distances = places.map(({ box }) => distanceTo(start.box, box, direction));
  const nearest = Math.min(...distances);

  return nearest === Infinity ? undefined : places[distances.indexOf(nearest)]?.spot;
}
