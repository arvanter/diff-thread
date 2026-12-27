import { PRESS, SPACE } from '../ui/values.js';
import { CLOSED_WIDTH, PATH_BUTTON_SIZE, pathButtonPlace } from './box-text.js';
import type { Size } from './card-text.js';
import type { AnyLayout } from './both-maps.js';
import { titleSize } from './folder-text.js';
import { BOX_TOP, type Box, type PlacedBox, type PlacedStory } from './layout.js';
import type { FileSpot, LineSpot, MapSpot, Spot } from './map-state.js';
import type { FileGroup, GroupFile } from '../model/file-groups.js';
import type { Folder, FolderSpot } from '../model/folders.js';
import { endAt, type GroupLayout, type PlacedGroup } from './boxes/group-layout.js';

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
const SMALL_CUT = 2 * MARGIN;
/** As wide as the frame of the map. */
const TOLERANCE = 1;

const ZOOM_BUTTONS_CORNER: Size = { width: 300, height: PRESS.press + SPACE.inside };
const REACT_FLOW_CORNER: Size = { width: 72, height: 28 };
/** A map that is lower or narrower may go on below the window of the browser. */
const SMALL_MAP: Size = { width: 710, height: 420 };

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

/** The map with boxes of files begins as a whole, however small that is. */
export function firstView(map: Size | AnyLayout, window: Size): MapPlace {
  const whole = wholeMap(map, window);

  return !('groups' in map) && isTooSmallToRead(whole.zoom) ? { ...whole, zoom: FULL_SIZE } : whole;
}

function isTooLong(length: number, room: number): boolean {
  return length > room - 2 * MARGIN;
}

function moveIntoRoom(start: number, length: number, room: number): number {
  if (isTooLong(length, room) || start < MARGIN) {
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

function lowestEdge({ x, width }: Box, window: Size): number {
  const height = window.height + ZOOM_BUTTONS_CORNER.height;

  if (x + width > window.width - ZOOM_BUTTONS_CORNER.width) {
    return window.height;
  }

  return x < REACT_FLOW_CORNER.width ? height - REACT_FLOW_CORNER.height : height;
}

function fits(start: number, length: number, room: number): boolean {
  return start >= 0 && start + length <= room;
}

/** Below zero before the start of the room, and without end for what is too long for it. */
function outOfRoom(start: number, length: number, room: number): number {
  if (fits(start, length, room)) {
    return 0;
  }

  if (isTooLong(length, room)) {
    return Infinity;
  }

  return start < 0 ? start : start + length - room;
}

type Shift = Pick<MapPlace, 'x' | 'y'>;

function cutOff(box: Box, window: Size, isSmall: boolean): Shift {
  const x = outOfRoom(box.x, box.width, window.width);
  const lowest = isSmall ? window.height - MARGIN : lowestEdge({ ...box, x: box.x - x }, window);

  return { x, y: outOfRoom(box.y, box.height, lowest) };
}

function isWithin(limit: number, { x, y }: Shift): boolean {
  return Math.round(Math.abs(x)) <= limit && Math.round(Math.abs(y)) <= limit;
}

function moveWithRoom(place: MapPlace, { x, y, width, height }: Box, window: Size): MapPlace {
  return {
    ...place,
    x: place.x + moveIntoRoom(x, width, window.width),
    y: place.y + moveIntoRoom(y, height, window.height),
  };
}

function isLow({ height }: Size): boolean {
  return height + ZOOM_BUTTONS_CORNER.height < SMALL_MAP.height;
}

/**
 * Moves the map no further than it has to, at the zoom it has. `window` ends above the zoom
 * buttons.
 */
export function moveIntoView(place: MapPlace, box: Box, window: Size): MapPlace {
  const shown = onScreen(box, place);
  const cut = cutOff(shown, window, isLow(window));

  return isWithin(SMALL_CUT, cut)
    ? { ...place, x: place.x - cut.x, y: place.y - cut.y }
    : moveWithRoom(place, shown, window);
}

/**
 * Moves the map no further than it has to, and only makes it larger where it can't be read.
 * `window` ends above the zoom buttons.
 */
export function bringIntoView(place: MapPlace, box: Box, window: Size): MapPlace {
  const zoom = Math.max(place.zoom, READABLE_ZOOM);
  const x = place.x + (box.x + box.width / 2) * (place.zoom - zoom);
  const y = place.y + (box.y + box.height / 2) * (place.zoom - zoom);
  const next = { x, y, zoom };
  const shown = onScreen(box, next);
  const cut = cutOff(shown, window, isLow(window) || window.width < SMALL_MAP.width);

  return isWithin(TOLERANCE, cut) ? next : moveWithRoom(next, shown, window);
}

export function isOutOfSight(box: Box, place: MapPlace, window: Size): boolean {
  const { x, y, width, height } = onScreen(box, place);

  return x + width <= 0 || y + height <= 0 || x >= window.width || y >= window.height;
}

export interface PlacedSpot<Kind extends Spot = Spot> {
  spot: Kind;
  box: Box;
}

/** A box of any map, with the spot of its title. */
interface MapBox<Kind extends Spot = Spot> extends PlacedSpot<Kind> {
  title: Box;
  isOpen: boolean;
  /** What stands in it; nothing while it is closed. */
  inside: PlacedSpot<Kind>[];
}

function movedInto(corner: Box, { x, y, width, height }: Box): Box {
  return { x: corner.x + x, y: corner.y + y, width, height };
}

function boxOfCards(placed: PlacedBox, spot: MapSpot | FolderSpot, title: Size): MapBox {
  const { isOpen, cards } = placed;

  return {
    box: placed,
    spot,
    title: movedInto(placed, { x: 0, y: 0, ...title }),
    isOpen,
    inside: cards.map((card) => ({
      spot: { ...spot, card: card.node.id },
      box: movedInto(placed, card),
    })),
  };
}

export function boxOfFiles(placed: PlacedGroup): MapBox<FileSpot> {
  const { group, files, width, height } = placed;

  return {
    box: placed,
    spot: { group },
    title: movedInto(placed, { x: 0, y: 0, width, height: files[0]?.y ?? height }),
    isOpen: true,
    inside: files.map((file) => ({
      spot: { group, file: file.file },
      box: movedInto(placed, file),
    })),
  };
}

function boxesOn(layout: AnyLayout): MapBox[] {
  if ('groups' in layout) {
    return layout.groups.map(boxOfFiles);
  }

  return 'stories' in layout
    ? layout.stories.map((placed) =>
        boxOfCards(
          placed,
          { story: placed.tree.story.number },
          { width: Math.min(CLOSED_WIDTH, placed.width), height: BOX_TOP },
        ),
      )
    : layout.folders.map((placed) =>
        boxOfCards(placed, { folder: placed.folder }, titleSize(placed.folder)),
      );
}

function ownerOf(spot: Spot): FileGroup | Folder | number {
  if ('group' in spot) {
    return spot.group;
  }

  return 'folder' in spot ? spot.folder : spot.story;
}

/** What it is in its box; undefined for the title. */
function partOf(spot: Spot): GroupFile | string | undefined {
  if ('group' in spot) {
    return 'file' in spot ? spot.file : undefined;
  }

  return spot.card;
}

function boxWith(layout: AnyLayout, spot: Spot): MapBox | undefined {
  return boxesOn(layout).find((box) => ownerOf(box.spot) === ownerOf(spot));
}

/** Where a spot is on the map, or the title of its box when that doesn't hold it. */
export function boxOfSpot(layout: AnyLayout, spot: Spot): Box | undefined {
  const found = boxWith(layout, spot);
  const part = found?.inside.find((there) => partOf(there.spot) === partOf(spot));

  return part?.box ?? found?.title;
}

/** What to show of a spot the reviewer goes to: what is in a box, or all of the box. */
export function boxToShow(layout: AnyLayout, spot: Spot): Box | undefined {
  return partOf(spot) === undefined ? boxWith(layout, spot)?.box : boxOfSpot(layout, spot);
}

/** With so much around it that its arrow is in sight. */
function endOfLine({ lines }: GroupLayout, { group, line }: LineSpot): Box | undefined {
  const placed = lines.find(({ link }) => link === line);
  const end = placed && endAt(placed, group);

  return (
    end && {
      x: end.x - SPACE.inside,
      y: end.y - SPACE.inside,
      width: 2 * SPACE.inside,
      height: 2 * SPACE.inside,
    }
  );
}

/** What to show of a spot that has the focus: what is in a box, an open box's title, or a closed box. */
export function boxInFocus(layout: AnyLayout, spot: Spot): Box | undefined {
  if ('line' in spot) {
    return 'groups' in layout ? endOfLine(layout, spot) : undefined;
  }

  const found = boxWith(layout, spot);

  return found?.isOpen === false ? found.box : boxOfSpot(layout, spot);
}

/** What to show when the button for a story's path has the focus. */
export function boxOfPathButton(placed: PlacedStory): Box {
  const { left, top } = pathButtonPlace(placed.tree.story, placed);

  return placed.isOpen ? { x: placed.x + left, y: placed.y + top, ...PATH_BUTTON_SIZE } : placed;
}

function spotsOn(layout: AnyLayout): PlacedSpot[] {
  return boxesOn(layout).flatMap(({ spot, title, isOpen, inside }) =>
    isOpen ? inside : [{ spot, box: title }],
  );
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
  const parts = inView.filter(({ spot }) => partOf(spot) !== undefined);
  const firstClosed = parts.length === 0 ? inView[0] : undefined;

  return (firstClosed ?? nearestToMiddle(parts.length === 0 ? spots : parts, move))?.spot;
}

/** What can be seen of a spot: itself, or the file of a box whose title is out of sight. */
export function partInSight(spot: Spot, move: MapMove): Spot | undefined {
  const { before, place, window } = move;
  const isInSight = (box: Box | undefined): boolean =>
    box !== undefined && !isOutOfSight(box, place, window);

  if (isInSight(boxOfSpot(before, spot))) {
    return spot;
  }

  const inside = partOf(spot) === undefined ? boxWith(before, spot)?.inside : [];

  return nearestToMiddle(inside?.filter(({ box }) => isInSight(box)) ?? [], move)?.spot;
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
