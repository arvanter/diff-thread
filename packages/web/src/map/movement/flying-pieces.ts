import { SPACE } from '../../ui/values.js';
import type { Size } from '../card-text.js';
import { copyBetweenBoxes, copyFor, newLayer, removeAll, type Copy } from './copies.js';
import { comesBack, comesIn, goesOut, isCovered, seenOf, showFade, type Fade } from './fades.js';
import {
  LINES_COME_BACK,
  PieceKind,
  piecesBetween,
  placeOf,
  type MapAtRest,
  type Piece,
  type PieceOnItsWay,
} from './pieces.js';
import { shareOf } from './curve.js';
import type { MapPlace } from '../view.js';

/** Cards never stick out of a file that grows, and the mark around one in focus is seen. */
const AROUND_A_FILE = `inset(-${String(SPACE.near)}px)`;

export interface FlyingPiece {
  piece: Piece;
  element: HTMLElement;
  /** Each fills the piece. The last one lies on top. */
  looks: Fade[];
  /** In a look, such as lines or the cards of a file that closes. */
  inside: Fade[];
}

/** What the map looked like before it changed, or a movement that it comes in the middle of. */
export interface OldLooks {
  copies: ReadonlyMap<string, Copy>;
  flying: readonly FlyingPiece[];
  /** Lines, words and glow between the boxes. */
  between: Fade | undefined;
  way: number;
}

export interface FlyingMap {
  pieces: FlyingPiece[];
  between: Fade | undefined;
}

function onTheWay({ flying, way }: OldLooks): PieceOnItsWay[] {
  return flying.map(({ piece }) => ({ piece, now: placeOf(piece, way) }));
}

/** They go out on their own, and the map below brings them back at their new places. */
export function linesThatGoOut(map: Element, { x, y, zoom }: MapPlace): Fade {
  const between = copyBetweenBoxes(map);

  between.style.transform = `translate(${String(x)}px, ${String(y)}px) scale(${String(zoom)})`;

  return goesOut(between);
}

/** Before the page draws the other map. */
export function looksBefore(
  before: MapAtRest,
  after: MapAtRest,
  { map, window }: { map: Element; window: Size },
): Pick<OldLooks, 'copies' | 'between'> {
  const copies = piecesBetween(before, after, { window })
    .filter(({ kind }) => kind !== PieceKind.whole)
    .flatMap((piece) => {
      const copy = copyFor(piece, map);

      return copy === undefined ? [] : [[piece.id, copy] as const];
    });

  return { copies: new Map(copies), between: linesThatGoOut(map, before.place) };
}

function oldLook(
  id: string,
  { flying, copies, way }: OldLooks,
  hasOwnCards: boolean,
): Pick<FlyingPiece, 'looks' | 'inside'> {
  const before = flying.find(({ piece }) => piece.id === id);
  const copy = copies.get(id);

  if (before !== undefined) {
    return {
      looks: before.looks.map((fade) => isCovered(fade.element, seenOf(fade, way))),
      inside: before.inside.map((fade) => goesOut(fade.element, seenOf(fade, way))),
    };
  }

  if (copy === undefined) {
    return { looks: [], inside: [] };
  }

  if (hasOwnCards) {
    removeAll(copy.cards);
  }

  return {
    looks: [isCovered(copy.element)],
    inside: [...copy.behind, ...copy.cards].map((element) => goesOut(element)),
  };
}

function inOneLook(piece: Piece, old: OldLooks, map: Element): FlyingPiece['looks'] {
  const before = old.flying.find((each) => each.piece.id === piece.id);

  if (before !== undefined) {
    return before.looks;
  }

  const copy = copyFor(piece, map);

  return copy ? [{ ...comesIn(copy.element), from: 1 }] : [];
}

function inTwoLooks(
  piece: Piece,
  old: OldLooks,
  { map, hasOwnCards }: { map: Element; hasOwnCards: boolean },
): Pick<FlyingPiece, 'looks' | 'inside'> {
  const { looks, inside } = oldLook(piece.id, old, hasOwnCards);
  const copy = copyFor(piece, map);

  if (copy === undefined) {
    return { looks: looks.map(({ element, from }) => goesOut(element, from)), inside };
  }

  if (hasOwnCards) {
    removeAll(copy.cards);
  }

  return {
    looks: [...looks, comesIn(copy.element)],
    inside: [...inside, ...copy.behind.map(comesBack)],
  };
}

/** Once the page has drawn the map `after`. */
export function flyingMap(
  [before, after]: readonly [MapAtRest, MapAtRest],
  old: OldLooks,
  { map, window }: { map: Element; window: Size },
): FlyingMap {
  const all = piecesBetween(before, after, { window, onTheWay: onTheWay(old) });
  const withCards = new Set(
    all.filter(({ kind }) => kind === PieceKind.card).map(({ group }) => group),
  );

  const pieces = all.map((piece) => {
    const { looks, inside } =
      piece.kind === PieceKind.whole
        ? { looks: inOneLook(piece, old, map), inside: [] }
        : inTwoLooks(piece, old, { map, hasOwnCards: withCards.has(piece.group) });

    const element = newLayer(...looks.map((look) => look.element));

    if (piece.kind === PieceKind.file) {
      element.style.clipPath = AROUND_A_FILE;
    }

    return { piece, looks, inside, element };
  });

  return { pieces, between: old.between };
}

function showPiece({ piece, element, looks, inside }: FlyingPiece, way: number): void {
  const { x, y, width, height, zoom } = placeOf(piece, way);

  element.style.transform = `translate(${String(x)}px, ${String(y)}px) scale(${String(zoom)})`;

  if (piece.kind !== PieceKind.whole || way === 0) {
    element.style.width = `${String(width / zoom)}px`;
    element.style.height = `${String(height / zoom)}px`;
  }

  [...looks, ...inside].forEach((fade) => {
    showFade(fade, way);
  });
}

export function showOnTheWay({ pieces, between }: FlyingMap, map: HTMLElement, way: number): void {
  pieces.forEach((each) => {
    showPiece(each, way);
  });

  if (between !== undefined) {
    showFade(between, way);
  }

  map.style.opacity = String(shareOf(way, LINES_COME_BACK, 1));
}
