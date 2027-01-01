import type { KeyboardEvent } from 'react';
import type { GroupSpot } from '../../model/file-groups.js';
import type { MapByGroup } from '../drawn-map.js';
import { getCheckBoxSpot, elementIdOf, type FileSpot } from '../map-state.js';
import { isPressedAlone } from '../use-map-moves.js';
import { isOpened, type GroupLayout } from './group-layout.js';
import { Direction, nearestSpot, placesOn } from './nearest-spot.js';

const ENTER = 'Enter';

const DIRECTIONS: ReadonlyMap<string, Direction> = new Map([
  ['ArrowLeft', Direction.left],
  ['ArrowRight', Direction.right],
  ['ArrowUp', Direction.up],
  ['ArrowDown', Direction.down],
]);

/** The box, file or card that has the focus. */
function focusedSpot(layout: GroupLayout, { target }: KeyboardEvent): FileSpot | undefined {
  return target instanceof Element
    ? placesOn(layout).find(({ spot }) => elementIdOf(spot) === target.id)?.spot
    : undefined;
}

/** The box whose round button has the focus. */
function boxOfButton({ groups }: GroupLayout, { target }: KeyboardEvent): FileSpot | undefined {
  const box = groups.find(
    ({ group }) =>
      target instanceof Element && elementIdOf({ group, isButton: true }) === target.id,
  );

  return box && { group: box.group };
}

/** The card or the file whose check box has the focus. */
function findSpotOfCheckBox(layout: GroupLayout, { target }: KeyboardEvent): FileSpot | undefined {
  return placesOn(layout).find(({ spot }) => {
    const checkBox = getCheckBoxSpot(spot);

    return checkBox && target instanceof Element && elementIdOf(checkBox) === target.id;
  })?.spot;
}

/** Gives the focus to the nearest box, file or card. Where there is none, the key goes on to the map. */
export function goToNearest(layout: GroupLayout, event: KeyboardEvent): void {
  const direction = DIRECTIONS.get(event.key);

  if (direction === undefined || !isPressedAlone(event)) {
    return;
  }

  const from =
    focusedSpot(layout, event) ?? boxOfButton(layout, event) ?? findSpotOfCheckBox(layout, event);
  const next = from && nearestSpot(layout, from, direction);

  if (next !== undefined) {
    event.preventDefault();
    event.stopPropagation();
    document.getElementById(elementIdOf(next))?.focus();
  }
}

/** Whether it is picked and stands for its box: the title of that, or a file in a closed one. */
function isPickedOpener({ layout, pick }: MapByGroup, spot: FileSpot): boolean {
  const { group, file }: Partial<GroupSpot> = pick?.spot ?? {};
  const isPicked = !('card' in spot) && spot.group === group && spot.file === file;

  return isPicked && (file === undefined || !isOpened(layout, spot.group));
}

/** Enter opens or closes the box that is picked, or the one of a picked file. While it is held it does nothing more. */
export function openPicked(
  map: MapByGroup,
  event: KeyboardEvent,
  onToggle: (spot: FileSpot) => void,
): void {
  const spot =
    event.key === ENTER && isPressedAlone(event) ? focusedSpot(map.layout, event) : undefined;

  if (spot === undefined) {
    return;
  }

  if (event.repeat) {
    event.preventDefault();
  } else if (isPickedOpener(map, spot)) {
    event.preventDefault();
    onToggle(spot);
  }
}
