import { PRESS, SPACE } from '../ui/values.js';
import { CLOSED_WIDTH, PATH_BUTTON_SIZE, pathButtonPlace } from './box-text.js';
import type { Size } from './card-text.js';
import type { AnyLayout } from './both-maps.js';
import { titleSize } from './folder-text.js';
import { BOX_TOP, type Box, type PlacedBox, type PlacedStory } from './layout.js';
import {
  spotsFrom,
  type CheckBoxSpot,
  type FileSpot,
  type LineSpot,
  type MapSpot,
  type Spot,
} from './map-state.js';
import type { FileGroup, GroupFile } from '../model/file-groups.js';
import type { Folder, FolderSpot } from '../model/folders.js';
import type { PlacedCode } from '../model/placed-code.js';
import { boxNameWidth, cornerButton, titleStripHeight } from './boxes/box-sizes.js';
import { placeCheckBox, fileNameWidth } from './boxes/file-shapes.js';
import { MARGIN, READABLE_ZOOM } from './boxes/readable-size.js';
import {
  endAt,
  linesOn,
  type FileLine,
  isOpenBox,
  type GroupLayout,
  type GroupLine,
  type PlacedFile,
  type PlacedGroup,
} from './boxes/group-layout.js';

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

/** What is brought into sight ends above the button for lines behind boxes, where that stands on the map. */
export interface RoomOnMap extends Size {
  hasListButton?: boolean;
  /** How much of the map is below the window of the browser. */
  belowWindow?: number;
}

export const FULL_SIZE = 1;
export const HIGHEST_ZOOM = 2;

const LOWEST_ZOOM = 0.1;
/** So much of the room across, and of the room down. */
const MIDDLE_AREA = 0.5;
const SMALL_CUT = 2 * MARGIN;
/** As wide as the frame of the map. */
const TOLERANCE = 1;

/** Far more than numbers are rounded by, and too little to see. */
export const ROUNDING = 0.01;

const ZOOM_BUTTONS_CORNER: Size = { width: 300, height: PRESS.press + SPACE.inside };
const REACT_FLOW_CORNER: Size = { width: 72, height: 28 };
/** Wide enough for a number of three digits, also in a wide font. */
const LIST_BUTTON_CORNER: Size = {
  width: 204,
  height: 2 * PRESS.press + SPACE.inside + SPACE.near,
};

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

export function onScreen({ x, y, width, height }: Box, place: MapPlace): Box {
  const { zoom } = place;

  return {
    x: place.x + x * zoom,
    y: place.y + y * zoom,
    width: width * zoom,
    height: height * zoom,
  };
}

function lowestEdge({ x, width }: Box, window: RoomOnMap): number {
  const covered = [
    window.belowWindow ?? 0,
    x + width > window.width - ZOOM_BUTTONS_CORNER.width ? ZOOM_BUTTONS_CORNER.height : 0,
    x < REACT_FLOW_CORNER.width ? REACT_FLOW_CORNER.height : 0,
    window.hasListButton === true && x < LIST_BUTTON_CORNER.width ? LIST_BUTTON_CORNER.height : 0,
  ];

  return window.height + ZOOM_BUTTONS_CORNER.height - Math.max(...covered);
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

function cutOff(box: Box, window: RoomOnMap): Shift {
  const x = outOfRoom(box.x, box.width, window.width);
  const lowest = lowestEdge({ ...box, x: box.x - x }, window);

  return { x, y: outOfRoom(box.y, box.height, lowest) };
}

function isWithin(limit: number, { x, y }: Shift): boolean {
  return Math.round(Math.abs(x)) <= limit && Math.round(Math.abs(y)) <= limit;
}

function moveWithRoom(place: MapPlace, box: Box, window: RoomOnMap): MapPlace {
  const x = moveIntoRoom(box.x, box.width, window.width);
  const lowest = Math.min(window.height, lowestEdge({ ...box, x: box.x + x }, window));

  return { ...place, x: place.x + x, y: place.y + moveIntoRoom(box.y, box.height, lowest) };
}

/**
 * Moves the map no further than it has to, at the zoom it has. `window` ends above the zoom
 * buttons.
 */
export function moveIntoView(place: MapPlace, box: Box, window: RoomOnMap): MapPlace {
  const shown = onScreen(box, place);

  return isWithin(TOLERANCE, cutOff(shown, window)) ? place : moveWithRoom(place, shown, window);
}

/**
 * Moves the map no further than it has to, and only makes it larger where it can't be read.
 * `window` ends above the zoom buttons.
 */
export function bringIntoView(place: MapPlace, box: Box, window: RoomOnMap): MapPlace {
  const zoom = Math.max(place.zoom, READABLE_ZOOM);
  const x = place.x + (box.x + box.width / 2) * (place.zoom - zoom);
  const y = place.y + (box.y + box.height / 2) * (place.zoom - zoom);
  const next = { x, y, zoom };
  const shown = onScreen(box, next);
  const cut = cutOff(shown, window);

  return isWithin(TOLERANCE, cut) ? next : moveWithRoom(next, shown, window);
}

/** How far a box has to go, at least, for its middle to be in the middle area of the room. */
function towardsMiddle(start: number, length: number, room: number): number {
  if (isTooLong(length, room)) {
    return MARGIN - start;
  }

  const middle = start + length / 2;
  const besideIt = (room * (1 - MIDDLE_AREA)) / 2;
  const least = Math.max(besideIt - middle, MARGIN - start);
  const most = Math.min(room - besideIt - middle, room - MARGIN - length - start);

  return Math.min(Math.max(0, least), most);
}

/** Moves the map no further than it has to for a box to be in its middle area, clear of the buttons. */
export function moveToMiddle(place: MapPlace, box: Box, window: RoomOnMap): MapPlace {
  const shown = onScreen(box, place);
  const height =
    window.height - Math.max(0, (window.belowWindow ?? 0) - ZOOM_BUTTONS_CORNER.height);

  const next = {
    ...place,
    x: place.x + towardsMiddle(shown.x, shown.width, window.width),
    y: place.y + towardsMiddle(shown.y, shown.height, height),
  };

  return moveIntoView(next, box, window);
}

/** Moves the map only as far as a box is cut off, as an edge does that is dragged. */
export function followEdge(place: MapPlace, box: Box, window: RoomOnMap): MapPlace {
  const shown = onScreen(box, place);
  const cut = cutOff(shown, window);

  return isWithin(SMALL_CUT, cut)
    ? { ...place, x: place.x - cut.x, y: place.y - cut.y }
    : moveWithRoom(place, shown, window);
}

export function isOutOfSight(box: Box, place: MapPlace, window: Size): boolean {
  const { x, y, width, height } = onScreen(box, place);

  return (
    x + width <= ROUNDING ||
    y + height <= ROUNDING ||
    x >= window.width - ROUNDING ||
    y >= window.height - ROUNDING
  );
}

export interface PlacedSpot<Kind extends Spot = Spot> {
  spot: Kind;
  box: Box;
}

interface PartOfBox<Kind extends Spot = Spot> extends PlacedSpot<Kind> {
  /** All of an opened file, whose place is its title. */
  whole?: Box;
  /** Where its name is, in a title that can be wider than the window. */
  name?: Box;
}

/** A box of any map, with the spot of its title. */
interface MapBox<Kind extends Spot = Spot> extends PlacedSpot<Kind> {
  title: Box;
  /** Where its name is, in a title that can be wider than the window. */
  name?: Box;
  isOpen: boolean;
  /** What stands in it, in the order of Tab; nothing while it is closed. */
  inside: PartOfBox<Kind>[];
}

export function movedInto(corner: Box, { x, y, width, height }: Box): Box {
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

/** A file, and then its cards when its box is opened. */
function partsOfFile(
  placed: PlacedGroup,
  { file, name, cards = [], ...at }: PlacedFile,
): PartOfBox<FileSpot>[] {
  const spot = { group: placed.group, file };
  const whole = movedInto(placed, at);
  const [first] = cards;

  if (first === undefined) {
    return [{ spot, box: whole }];
  }

  const title = { ...whole, height: first.y };

  return [
    { spot, box: title, whole, name: { ...title, width: fileNameWidth(name) } },
    ...cards.map((card) => ({
      spot: { ...spot, card: card.content.card },
      box: movedInto(whole, card),
    })),
  ];
}

export function boxOfFiles(placed: PlacedGroup): MapBox<FileSpot> {
  const { group, files, x, y, width, height } = placed;
  const isOpened = isOpenBox(placed);
  const titleHeight = isOpened ? titleStripHeight(group) : (files[0]?.y ?? height);
  const title = { x, y, width, height: titleHeight };

  return {
    box: placed,
    spot: { group },
    title,
    ...(isOpened ? { name: { ...title, width: boxNameWidth(group) } } : {}),
    isOpen: true,
    inside: files.flatMap((file) => partsOfFile(placed, file)),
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

/** The lines that found no free way, first those between boxes. A button opens their list. */
export function linesWithoutWay(layout: AnyLayout | undefined): (GroupLine | FileLine)[] {
  return layout && 'groups' in layout
    ? linesOn(layout).filter(({ hasFreeWay }) => !hasFreeWay)
    : [];
}

function ownerOf(spot: Spot): FileGroup | Folder | number {
  if ('group' in spot) {
    return spot.group;
  }

  return 'folder' in spot ? spot.folder : spot.story;
}

/** What it is in its box; undefined for the title. */
function partOf(spot: Spot): PlacedCode | GroupFile | string | undefined {
  if ('card' in spot) {
    return spot.card;
  }

  return 'file' in spot ? spot.file : undefined;
}

function boxWith(layout: AnyLayout, spot: Spot): MapBox | undefined {
  return boxesOn(layout).find((box) => ownerOf(box.spot) === ownerOf(spot));
}

/** The smallest part of the box that is or holds the spot; undefined when only the title does. */
function partAt({ inside }: MapBox, spot: Spot): PartOfBox | undefined {
  return spotsFrom(spot).flatMap(
    (each) => inside.find((there) => partOf(there.spot) === partOf(each)) ?? [],
  )[0];
}

/** Undefined while its box is closed. */
function findBoxOfCheckBox(found: MapBox, spot: CheckBoxSpot): Box | undefined {
  const isOnCard = 'card' in spot;
  const part = found.inside.find((there) => partOf(there.spot) === partOf(spot));

  return part && (isOnCard || part.whole) ? placeCheckBox(part.box, isOnCard) : undefined;
}

/** Where a spot is on the map: a card, or else its file, or else the title of its box; or a button on one of them. */
export function boxOfSpot(layout: AnyLayout, spot: Spot): Box | undefined {
  const found = boxWith(layout, spot);

  if ('isButton' in spot) {
    return found && cornerButton(found.box);
  }

  const checkBox = found && 'isCheckBox' in spot ? findBoxOfCheckBox(found, spot) : undefined;

  return found && (checkBox ?? partAt(found, spot)?.box ?? found.title);
}

/** The same, but of the title of a box of files its name: the rest can reach far past the window. */
export function placeToSee(layout: AnyLayout, spot: Spot): Box | undefined {
  const box = boxOfSpot(layout, spot);
  const isTitle = 'group' in spot && !('isButton' in spot) && partOf(spot) === undefined;

  return box && isTitle ? { ...box, width: boxNameWidth(spot.group) } : box;
}

/** All of a spot: what is in a box, or the box. */
export function boxToShow(layout: AnyLayout, spot: Spot): Box | undefined {
  const found = boxWith(layout, spot);

  if (found === undefined || partOf(spot) === undefined) {
    return found?.box;
  }

  const part = partAt(found, spot);

  return part?.whole ?? part?.box ?? found.title;
}

/** With so much around it that its arrow is in sight. */
function endOfLine(
  { groups, lines }: GroupLayout,
  { group, file, line }: LineSpot,
): Box | undefined {
  const box = file && groups.find((placed) => placed.group === group);
  const placed = [...lines, ...(box?.lines ?? [])].find(({ link }) => link === line);
  const end = placed && endAt(placed, file ?? group);
  const { x, y } = box ?? { x: 0, y: 0 };

  return (
    end && {
      x: x + end.x - SPACE.inside,
      y: y + end.y - SPACE.inside,
      width: 2 * SPACE.inside,
      height: 2 * SPACE.inside,
    }
  );
}

function nameInFocus(found: MapBox, spot: Spot): Box {
  const part = partAt(found, spot);

  return part === undefined ? (found.name ?? found.title) : (part.name ?? part.box);
}

/**
 * What to show of a spot that has the focus: what is in a box, an open box's title, or a closed box.
 * Of a title that can be wider than the window it is the name, so that one in sight doesn't move.
 */
export function boxInFocus(layout: AnyLayout, spot: Spot): Box | undefined {
  if ('isButton' in spot || 'isCheckBox' in spot) {
    return boxOfSpot(layout, spot);
  }

  const end = 'line' in spot && 'groups' in layout ? endOfLine(layout, spot) : undefined;
  const found = boxWith(layout, spot);

  return end ?? (found?.isOpen === true ? nameInFocus(found, spot) : found?.box);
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

  return (
    fits(x + ROUNDING, width - 2 * ROUNDING, window.width) &&
    fits(y + ROUNDING, height - 2 * ROUNDING, window.height)
  );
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
    if (nearest === undefined || squaredDistanceOf(spot) < squaredDistanceOf(nearest) - ROUNDING) {
      nearest = spot;
    }
  }

  return nearest;
}

function nearestInSight(before: GroupLayout, move: MapMove): Spot | undefined {
  const linked = new Set(before.lines.flatMap(({ link }) => [link.first, link.second]));
  const parts = before.groups.flatMap((placed) => boxOfFiles(placed).inside);
  const allInSight = parts.filter(({ box }) => isInView(box, move));
  const partly = parts.filter(({ box }) => !isOutOfSight(box, move.place, move.window));
  const seen = [allInSight, partly].find(({ length }) => length > 0) ?? parts;
  const withLine = seen.filter(({ spot }) => linked.has(spot.group));

  return nearestToMiddle(withLine.length === 0 ? seen : withLine, move)?.spot;
}

function spotInSight(move: MapMove): Spot | undefined {
  if ('groups' in move.before) {
    return nearestInSight(move.before, move);
  }

  const spots = spotsOn(move.before);
  const inView = spots.filter(({ box }) => isInView(box, move));
  const parts = inView.filter(({ spot }) => partOf(spot) !== undefined);
  const firstClosed = parts.length === 0 ? inView[0] : undefined;

  return (firstClosed ?? nearestToMiddle(parts.length === 0 ? spots : parts, move))?.spot;
}

/** What can be seen of a spot: itself, or what is in it when its title is out of sight. */
export function partInSight(spot: Spot, move: MapMove): Spot | undefined {
  const { before, place, window } = move;
  const isInSight = (box: Box | undefined): boolean =>
    box !== undefined && !isOutOfSight(box, place, window);

  if (isInSight(boxOfSpot(before, spot))) {
    return spot;
  }

  const part = partOf(spot);
  const inside = boxWith(before, spot)?.inside.filter(({ box }) => isInSight(box)) ?? [];
  const ofSpot = inside.filter(
    (there) => part === undefined || ('file' in there.spot && there.spot.file === part),
  );

  return nearestToMiddle(ofSpot, move)?.spot;
}

/** Leaves the map as it is in a direction in which all of it is in sight there. */
function leftWhereItFits({ place, window, after }: MapMove, next: MapPlace): MapPlace {
  const isWidthInView = fits(place.x, after.width * next.zoom, window.width);
  const isAllInView = isWidthInView && fits(place.y, after.height * next.zoom, window.height);

  return {
    ...next,
    x: isWidthInView ? place.x : next.x,
    y: isAllInView ? place.y : next.y,
  };
}

interface Stretch {
  start: number;
  length: number;
}

/** How far the map can slide to show more of itself, below zero towards the start of the window. */
function unusedRoom({ start, length }: Stretch, room: number): number {
  const margin = length > room ? MARGIN : Math.min(MARGIN, (room - length) / 2);
  const end = room - start - length;

  return (
    Math.max(0, Math.min(end - margin, margin - start)) -
    Math.max(0, Math.min(start - margin, margin - end))
  );
}

/** A map that was beside empty space already stays. */
function slideInto(room: number, was: Stretch, now: Stretch): number {
  const unused = unusedRoom(now, room);

  return Math.abs(unusedRoom(was, room)) <= MARGIN && Math.abs(unused) > MARGIN ? unused : 0;
}

/** Slides the map out of the empty space that new places brought beside it, and no further. */
function besideNoNewRoom({ place, window, before, after }: MapMove, next: MapPlace): MapPlace {
  const x = slideInto(
    window.width,
    { start: place.x, length: before.width * place.zoom },
    { start: next.x, length: after.width * next.zoom },
  );
  const y = slideInto(
    window.height,
    { start: place.y, length: before.height * place.zoom },
    { start: next.y, length: after.height * next.zoom },
  );

  return { ...next, x: next.x + x, y: next.y + y };
}

/**
 * Keeps one spot where it is on the screen when the places on the map change: `kept`, or else what
 * is in sight. Without `kept`, the map with boxes of files still slides out of new empty space, and
 * the others don't move in a direction in which the whole map still fits where it is. A map that got
 * smaller than it can be zoomed out to is zoomed in that far.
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

  const steady = {
    x: x + (from.x * place.zoom - to.x * zoom),
    y: y + (from.y * place.zoom - to.y * zoom),
    zoom,
  };

  if (kept !== undefined) {
    return steady;
  }

  return 'groups' in after ? besideNoNewRoom(move, steady) : leftWhereItFits(move, steady);
}
