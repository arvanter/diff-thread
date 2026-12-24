import { CLOSED_WIDTH, PATH_BUTTON_SIZE, pathButtonPlace } from './box-text.js';
import type { Size } from './card-text.js';
import { BOX_TOP, type Box, type MapLayout, type PlacedStory } from './layout.js';
import type { MapSpot } from './map-state.js';

/** A point of the map is on the screen at its own place times `zoom`, plus `x` and `y`. */
export interface MapPlace {
  x: number;
  y: number;
  zoom: number;
}

export interface MapMove {
  place: MapPlace;
  window: Size;
  before: MapLayout;
  after: MapLayout;
}

export const FULL_SIZE = 1;
export const HIGHEST_ZOOM = 2;

const READABLE_ZOOM = 0.6;
const LOWEST_ZOOM = 0.1;
const MARGIN = 24;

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

function storyAt({ stories }: MapLayout, { story }: MapSpot): PlacedStory | undefined {
  return stories.find(({ tree }) => tree.story.number === story);
}

export function boxOfSpot(layout: MapLayout, spot: MapSpot): Box | undefined {
  const story = storyAt(layout, spot);

  if (story === undefined) {
    return undefined;
  }

  const { x, y, width, height } = story.cards.find(({ node }) => node.id === spot.card) ?? {
    x: 0,
    y: 0,
    width: Math.min(CLOSED_WIDTH, story.width),
    height: BOX_TOP,
  };

  return { x: story.x + x, y: story.y + y, width, height };
}

/** What to show of a spot the reviewer goes to: a card, or all of a story. */
export function boxToShow(layout: MapLayout, spot: MapSpot): Box | undefined {
  return spot.card === undefined ? storyAt(layout, spot) : boxOfSpot(layout, spot);
}

/** What to show of a spot that has the focus: a card, an open story's title, or a closed story. */
export function boxInFocus(layout: MapLayout, spot: MapSpot): Box | undefined {
  const story = storyAt(layout, spot);

  return story?.isOpen === false ? story : boxOfSpot(layout, spot);
}

/** What to show when the button for a story's path has the focus. */
export function boxOfPathButton(placed: PlacedStory): Box {
  const { left, top } = pathButtonPlace(placed.tree.story, placed);

  return placed.isOpen ? { x: placed.x + left, y: placed.y + top, ...PATH_BUTTON_SIZE } : placed;
}

interface PlacedSpot {
  spot: MapSpot;
  box: Box;
}

function spotsOn(layout: MapLayout): PlacedSpot[] {
  const spots: MapSpot[] = layout.stories.flatMap(({ tree: { story }, isOpen, cards }) =>
    isOpen
      ? cards.map(({ node }) => ({ story: story.number, card: node.id }))
      : [{ story: story.number }],
  );

  return spots.flatMap((spot) => {
    const box = boxOfSpot(layout, spot);

    return box === undefined ? [] : [{ spot, box }];
  });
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

function spotInSight(move: MapMove): MapSpot | undefined {
  const spots = spotsOn(move.before);
  const inView = spots.filter(({ box }) => isInView(box, move));
  const cards = inView.filter(({ spot }) => spot.card !== undefined);
  const firstClosed = cards.length === 0 ? inView[0] : undefined;

  return (firstClosed ?? nearestToMiddle(cards.length === 0 ? spots : cards, move))?.spot;
}

/**
 * Keeps one spot where it is on the screen when the places on the map change: `kept`, or else what
 * is in sight. In a direction in which the whole map still fits where it is, it doesn't move. A
 * map that got smaller than it can be zoomed out to is zoomed in that far.
 */
export function placeAfter(move: MapMove, kept: MapSpot | undefined): MapPlace {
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
