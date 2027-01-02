import type { FileGroup } from '../../model/file-groups.js';
import { cornerButton } from '../boxes/box-sizes.js';
import { placeCheckBox } from '../boxes/file-shapes.js';
import { isOpenBox, type GroupLayout, type PlacedGroup } from '../boxes/group-layout.js';
import { ofBox, type Point } from '../boxes/lane-grid.js';
import type { Size } from '../card-text.js';
import type { Box } from '../layout.js';
import {
  getCheckBoxSpot,
  elementIdOf,
  type ButtonSpot,
  type CheckBoxSpot,
  type FileSpot,
  type Spot,
} from '../map-state.js';
import { ROUNDING, boxOfFiles, movedInto, onScreen, type MapPlace } from '../view.js';
import { shareOf } from './curve.js';

export const PieceKind = {
  /** A box that keeps its shape, with all that is in it. */
  whole: 'whole',
  /** A box without its files, its cards and its button. */
  frame: 'frame',
  button: 'button',
  file: 'file',
  card: 'card',
} as const;

export type PieceKind = (typeof PieceKind)[keyof typeof PieceKind];

/** Counted from the corner of the window of the map. What is drawn there is `zoom` times as large. */
export interface SeenPlace extends Readonly<Box> {
  readonly zoom: number;
}

export interface Piece {
  /** Of what it shows; a box has that of its title. */
  id: string;
  kind: PieceKind;
  group: FileGroup;
  from: SeenPlace;
  to: SeenPlace;
}

export interface PieceOnItsWay {
  piece: Piece;
  now: SeenPlace;
}

export interface MapAtRest {
  layout: GroupLayout;
  place: MapPlace;
}

interface Part extends Pick<Piece, 'id' | 'kind'> {
  /** On the map. */
  box: Box;
}

/** From here on the new look covers the old one. */
export const NEW_LOOK_IS_THERE = 0.5;
export const LINES_ARE_GONE = 1 / 3;
export const LINES_COME_BACK = 2 / 3;

const AROUND_WINDOW = 60;
const EASY_TO_SEE = 0.3;

function seen(box: Box, place: MapPlace): SeenPlace {
  return { ...onScreen(box, place), zoom: place.zoom };
}

function partsOf(placed: PlacedGroup, hasOwnCards: boolean): Part[] {
  const { group, files, x, y, width, height } = placed;

  return [
    { id: elementIdOf({ group }), kind: PieceKind.frame, box: { x, y, width, height } },
    {
      id: elementIdOf({ group, isButton: true }),
      kind: PieceKind.button,
      box: cornerButton(placed),
    },
    ...files.flatMap(({ file, cards = [], ...at }) => {
      const box = movedInto(placed, at);

      return [
        { id: elementIdOf({ group, file }), kind: PieceKind.file, box },
        ...(hasOwnCards ? cards : []).map(({ content: { card }, ...inFile }) => ({
          id: elementIdOf({ group, file, card }),
          kind: PieceKind.card,
          box: movedInto(box, inFile),
        })),
      ];
    }),
  ];
}

/** Whether a box only gets another place. The inside of a box is worked out once for each look. */
function keepsItsShape(before: PlacedGroup, after: PlacedGroup): boolean {
  return (
    before.files === after.files && before.width === after.width && before.height === after.height
  );
}

/** Where the whole map would be if this box were on it at that place. */
function mapAround({ x, y }: PlacedGroup, now: SeenPlace): MapPlace {
  return { x: now.x - x * now.zoom, y: now.y - y * now.zoom, zoom: now.zoom };
}

function isNearWindow({ x, y, width, height }: Box, window: Size): boolean {
  return (
    x < window.width + AROUND_WINDOW &&
    y < window.height + AROUND_WINDOW &&
    x + width > -AROUND_WINDOW &&
    y + height > -AROUND_WINDOW
  );
}

function piecesOfBox(
  [was, before]: readonly [PlacedGroup, MapPlace],
  [is, after]: readonly [PlacedGroup, MapPlace],
  onTheWay: readonly PieceOnItsWay[],
): Piece[] {
  const { group } = is;
  const whole = onTheWay.find(({ piece }) => piece.kind === PieceKind.whole);
  const isInParts = onTheWay.length > 0 && whole === undefined;
  const from = whole ? mapAround(was, whole.now) : before;

  if (!isInParts && keepsItsShape(was, is)) {
    const id = elementIdOf({ group });

    return [{ id, kind: PieceKind.whole, group, from: seen(was, from), to: seen(is, after) }];
  }

  const hasOwnCards =
    isOpenBox(was) &&
    isOpenBox(is) &&
    (!isInParts || onTheWay.some(({ piece }) => piece.kind === PieceKind.card));
  const places = new Map(
    partsOf(was, hasOwnCards).map(({ id, box }) => [id, seen(box, from)] as const),
  );

  if (isInParts) {
    onTheWay.forEach(({ piece, now }) => places.set(piece.id, now));
  }

  const pieces = partsOf(is, hasOwnCards).map(({ id, kind, box }) => {
    const to = seen(box, after);

    return { id, kind, group, from: places.get(id) ?? to, to };
  });
  const leftOver = isInParts
    ? onTheWay.filter(({ piece }) => !pieces.some(({ id }) => id === piece.id))
    : [];

  return [...pieces, ...leftOver.map(({ piece, now }) => ({ ...piece, from: now, to: now }))];
}

/**
 * What is seen moving from one map to the other, in the order in which it lies on top of each
 * other. What is `onTheWay` already goes on from where it is.
 */
export function piecesBetween(
  before: MapAtRest,
  after: MapAtRest,
  { window, onTheWay = [] }: { window: Size; onTheWay?: readonly PieceOnItsWay[] },
): Piece[] {
  return after.layout.groups
    .flatMap((is, i) =>
      piecesOfBox(
        [ofBox(before.layout.groups, i), before.place],
        [is, after.place],
        onTheWay.filter(({ piece }) => piece.group === is.group),
      ),
    )
    .filter(({ from, to }) => isNearWindow(from, window) || isNearWindow(to, window));
}

function between(from: number, to: number, way: number): number {
  return way >= 1 || Math.abs(to - from) < ROUNDING ? to : from + (to - from) * way;
}

/** Its edges move, so what stands on the same corner at both ends does so all the way. */
export function placeOf({ from, to }: Pick<Piece, 'from' | 'to'>, way: number): SeenPlace {
  return {
    x: between(from.x, to.x, way),
    y: between(from.y, to.y, way),
    width: between(from.width, to.width, way),
    height: between(from.height, to.height, way),
    zoom: between(from.zoom, to.zoom, way),
  };
}

/** Where a part of a piece is, by where both end. One as wide or as high as the piece stays so. */
function carriedBy({ from, to }: Piece, end: SeenPlace, way: number): Box {
  const now = placeOf({ from, to }, way);
  const larger = now.zoom / to.zoom;
  const getSize = (side: 'width' | 'height'): number =>
    Math.abs(end[side] - to[side]) < ROUNDING ? now[side] : end[side] * larger;

  return {
    x: now.x + (end.x - to.x) * larger,
    y: now.y + (end.y - to.y) * larger,
    width: getSize('width'),
    height: getSize('height'),
  };
}

function isAt({ x, y }: Point, box: Box): boolean {
  return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
}

interface MovingMap {
  /** Where the movement ends. */
  after: MapAtRest;
  pieces: readonly Piece[];
  way: number;
}

/** A card that moves on its own is the piece, and what is in a piece is carried by it. */
function getPlaceInPiece(piece: Piece, end: SeenPlace, way: number): SeenPlace {
  const now = placeOf(piece, way);

  return piece.kind === PieceKind.card ? now : { ...carriedBy(piece, end, way), zoom: now.zoom };
}

/** At the right end of its card or title, however wide that is on the way. */
function isAtCheckBox(point: Point, { zoom, ...place }: SeenPlace, isOnCard: boolean): boolean {
  const atFullSize = { x: 0, y: 0, width: place.width / zoom, height: place.height / zoom };

  return isAt(
    { x: (point.x - place.x) / zoom, y: (point.y - place.y) / zoom },
    placeCheckBox(atFullSize, isOnCard),
  );
}

interface SpotToSee {
  spot: FileSpot | ButtonSpot;
  box: Box;
  /** Of a card, or of an opened file. */
  checkBox?: CheckBoxSpot | undefined;
}

function listSpotsToSee(placed: PlacedGroup): SpotToSee[] {
  const { group } = placed;
  const { title, inside } = boxOfFiles(placed);

  return [
    { spot: { group }, box: title },
    { spot: { group, isButton: true }, box: cornerButton(placed) },
    ...inside.map(({ spot, box }) => ({
      spot,
      box,
      checkBox: isOpenBox(placed) ? getCheckBoxSpot(spot) : undefined,
    })),
  ];
}

interface SeenPieces extends MovingMap {
  byId: ReadonlyMap<string, Piece>;
}

/** Undefined for what isn't easy to see yet. */
function findPlaceOfSpot(
  { spot, box }: SpotToSee,
  { byId, after, way }: SeenPieces,
): SeenPlace | undefined {
  const { group } = spot;
  const own = byId.get(elementIdOf(spot));
  const ofFile = 'file' in spot ? byId.get(elementIdOf({ group, file: spot.file })) : undefined;
  const piece = own ?? ofFile ?? byId.get(elementIdOf({ group }));
  const isNewLookSeen = shareOf(way, 0, NEW_LOOK_IS_THERE) > EASY_TO_SEE;
  const isSeen = own !== undefined || piece?.kind === PieceKind.whole || isNewLookSeen;

  return piece && isSeen ? getPlaceInPiece(piece, seen(box, after.place), way) : undefined;
}

/** What is seen at a point of the window. The ground of a box is the empty map. */
export function spotAt(point: Point, map: MovingMap): Spot | undefined {
  const seenPieces = { ...map, byId: new Map(map.pieces.map((piece) => [piece.id, piece])) };

  const onTop = map.after.layout.groups
    .flatMap(listSpotsToSee)
    .flatMap(({ checkBox, ...toSee }) => {
      const place = findPlaceOfSpot(toSee, seenPieces);

      return place && isAt(point, place) ? [{ spot: toSee.spot, checkBox, place }] : [];
    })
    .at(-1);

  if (onTop?.checkBox && isAtCheckBox(point, onTop.place, 'card' in onTop.checkBox)) {
    return onTop.checkBox;
  }

  return onTop?.spot;
}
