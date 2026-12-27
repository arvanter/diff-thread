import { SPACE } from '../ui/values.js';
import { CLOSED_WIDTH, PATH_BUTTON_SIZE, pathButtonPlace } from './box-text.js';
import type { Size } from './card-text.js';
import type { AnyLayout } from './both-maps.js';
import { titleSize } from './folder-text.js';
import { BOX_TOP, type Box, type PlacedBox, type PlacedStory } from './layout.js';
import type { MapSpot, Spot } from './map-state.js';
import type { Folder, FolderSpot } from '../model/folders.js';

/** A point of the map is on the screen at its own place times `zoom`, plus `x` and `y`. */
export interface MapPlace {
  x: number;
  y: number;
  zoom: number;
}

export interface MapMove {
  place: MapPlace;
  window: Size;
  before: AnyLayout;
  after: AnyLayout;
}

export const FULL_SIZE = 1;
export const HIGHEST_ZOOM = 2;

const READABLE_ZOOM = 0.6;
const LOWEST_ZOOM = 0.1;
const MARGIN = SPACE.part;

export function isTooSmallToRead(zoom: number): boolean {
  return zoom < READABLE_ZOOM;
}

function zoomToFit(map: Size, window: Size): number {
  const zoom = Math.min(
    FULL_SIZE,
    (window.width - 2 * MARGIN) / map.width,
    (window.height - 2 * MARGIN) / map.height,
  );

  return zoom > 0 ? zoom : LOWEST_ZOOM;
}

export function lowestZoom(map: Size, window: Size): number {
  return Math.min(LOWEST_ZOOM, zoomToFit(map, window));
}

export function wholeMap(map: Size, window: Size): MapPlace {
  return { x: MARGIN, y: MARGIN, zoom: zoomToFit(map, window) };
}

export function firstView(map: Size, window: Size): MapPlace {
  const whole = wholeMap(map, window);

  return isTooSmallToRead(whole.zoom) ? { ...whole, zoom: FULL_SIZE } : whole;
}

function moveIntoRoom(start: number, length: number, room: number): number {
  const isTooLong = length > room - 2 * MARGIN;

  if (isTooLong || start < MARGIN) {
    return MARGIN - start;
  }

  return Math.min(0, room - MARGIN - (start + length));
}

function onScreen({ x, y, width, height }: Box, place: MapPlace): Box {
  const { zoom } = place;

  return {
    x: place.x + x * zoom,
    y: place.y + y * zoom,
    width: width * zoom,
    height: height * zoom,
  };
}

/** Moves the map no further than it has to, at the zoom it has. */
export function moveIntoView(place: MapPlace, box: Box, window: Size): MapPlace {
  const { x, y, width, height } = onScreen(box, place);

  return {
    ...place,
    x: place.x + moveIntoRoom(x, width, window.width),
    y: place.y + moveIntoRoom(y, height, window.height),
  };
}

/** Moves the map no further than it has to, and only makes it larger where it can't be read. */
export function bringIntoView(place: MapPlace, box: Box, window: Size): MapPlace {
  const zoom = Math.max(place.zoom, READABLE_ZOOM);
  const x = place.x + (box.x + box.width / 2) * (place.zoom - zoom);
  const y = place.y + (box.y + box.height / 2) * (place.zoom - zoom);

  return moveIntoView({ x, y, zoom }, box, window);
}

export function isOutOfSight(box: Box, place: MapPlace, window: Size): boolean {
  const { x, y, width, height } = onScreen(box, place);

  return x + width <= 0 || y + height <= 0 || x >= window.width || y >= window.height;
}

interface PlacedSpot {
  spot: Spot;
  box: Box;
}

/** A box of any map, with the spot and the room of its title. */
interface MapBox extends PlacedSpot {
  title: Size;
  isOpen: boolean;
  /** What stands in it, from its corner; nothing while it is closed. */
  inside: PlacedSpot[];
}

/** With its cards. */
function mapBox(placed: PlacedBox, spot: MapSpot | FolderSpot, title: Size): MapBox {
  const { isOpen, cards } = placed;

  return {
    box: placed,
    spot,
    title,
    isOpen,
    inside: cards.map((card) => ({ box: card, spot: { ...spot, card: card.node.id } })),
  };
}

function boxesOn(layout: AnyLayout): MapBox[] {
  return 'stories' in layout
    ? layout.stories.map((placed) =>
        mapBox(
          placed,
          { story: placed.tree.story.number },
          { width: Math.min(CLOSED_WIDTH, placed.width), height: BOX_TOP },
        ),
      )
    : layout.folders.map((placed) =>
        mapBox(placed, { folder: placed.folder }, titleSize(placed.folder)),
      );
}

function ownerOf(spot: Spot): Folder | number {
  return 'folder' in spot ? spot.folder : spot.story;
}

/** What it is in its box; undefined for the title. */
function partOf({ card }: Spot): string | undefined {
  return card;
}

function boxWith(layout: AnyLayout, spot: Spot): MapBox | undefined {
  return boxesOn(layout).find((box) => ownerOf(box.spot) === ownerOf(spot));
}

function titleOf({ box, title }: MapBox): Box {
  return { x: box.x, y: box.y, ...title };
}

function insideOf({ box, inside }: MapBox): PlacedSpot[] {
  return inside.map(({ spot, box: { x, y, width, height } }) => ({
    spot,
    box: { x: box.x + x, y: box.y + y, width, height },
  }));
}

/** Where a spot is on the map, or the title of its box when that doesn't hold it. */
export function boxOfSpot(layout: AnyLayout, spot: Spot): Box | undefined {
  const found = boxWith(layout, spot);
  const part = found && insideOf(found).find((there) => partOf(there.spot) === partOf(spot));

  return part?.box ?? (found && titleOf(found));
}

/** What to show of a spot the reviewer goes to: what is in a box, or all of the box. */
export function boxToShow(layout: AnyLayout, spot: Spot): Box | undefined {
  return partOf(spot) === undefined ? boxWith(layout, spot)?.box : boxOfSpot(layout, spot);
}

/** What to show of a spot that has the focus: a card, an open box's title, or a closed box. */
export function boxInFocus(layout: AnyLayout, spot: Spot): Box | undefined {
  const found = boxWith(layout, spot);

  return found?.isOpen === false ? found.box : boxOfSpot(layout, spot);
}

/** What to show when the button for a story's path has the focus. */
export function boxOfPathButton(placed: PlacedStory): Box {
  const { left, top } = pathButtonPlace(placed.tree.story, placed);

  return placed.isOpen ? { x: placed.x + left, y: placed.y + top, ...PATH_BUTTON_SIZE } : placed;
}

function spotsOn(layout: AnyLayout): PlacedSpot[] {
  return boxesOn(layout).flatMap((found) =>
    found.isOpen ? insideOf(found) : [{ spot: found.spot, box: titleOf(found) }],
  );
}

function fits(start: number, length: number, room: number): boolean {
  return start >= 0 && start + length <= room;
}

function isInView(box: Box, { place, window }: MapMove): boolean {
  const { x, y, width, height } = onScreen(box, place);

  return fits(x, width, window.width) && fits(y, height, window.height);
}

function nearestToMiddle(
  spots: readonly PlacedSpot[],
  { place, window }: MapMove,
): PlacedSpot | undefined {
  const middle = {
    x: (window.width / 2 - place.x) / place.zoom,
    y: (window.height / 2 - place.y) / place.zoom,
  };

  const squaredDistanceOf = ({ box }: PlacedSpot): number => {
    const x = box.x + box.width / 2 - middle.x;
    const y = box.y + box.height / 2 - middle.y;

    return x * x + y * y;
  };

  let nearest: PlacedSpot | undefined;

  for (const spot of spots) {
    if (nearest === undefined || squaredDistanceOf(spot) < squaredDistanceOf(nearest)) {
      nearest = spot;
    }
  }

  return nearest;
}

function spotInSight(move: MapMove): Spot | undefined {
  const spots = spotsOn(move.before);
  const inView = spots.filter(({ box }) => isInView(box, move));
  const cards = inView.filter(({ spot }) => partOf(spot) !== undefined);
  const firstClosed = cards.length === 0 ? inView[0] : undefined;

  return (firstClosed ?? nearestToMiddle(cards.length === 0 ? spots : cards, move))?.spot;
}

/**
 * Keeps one spot where it is on the screen when the places on the map change: `kept`, or else what
 * is in sight. In a direction in which the whole map still fits where it is, it doesn't move. A
 * map that got smaller than it can be zoomed out to is zoomed in that far.
 */
export function placeAfter(move: MapMove, kept: Spot | undefined): MapPlace {
  const { place, before, after, window } = move;
  const { x, y } = place;
  const zoom = Math.max(place.zoom, lowestZoom(after, window));
  const spot = kept ?? spotInSight(move);
  const from = spot && boxOfSpot(before, spot);
  const to = spot && boxOfSpot(after, spot);

  if (from === undefined || to === undefined) {
    return place;
  }

  const isWidthInView = kept === undefined && fits(x, after.width * zoom, window.width);
  const isAllInView = isWidthInView && fits(y, after.height * zoom, window.height);

  return {
    x: isWidthInView ? x : x + (from.x * place.zoom - to.x * zoom),
    y: isAllInView ? y : y + (from.y * place.zoom - to.y * zoom),
    zoom,
  };
}
