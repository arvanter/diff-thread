import { BoxKind } from '../../ui/frame.js';
import { PRESS } from '../../ui/values.js';
import { BESIDE_CHECK_BOX } from '../boxes/file-shapes.js';
import { PieceKind, type Piece } from './pieces.js';

/** On the map while its boxes are seen moving above it, and it isn't seen itself. */
export const IS_BELOW = 'data-is-below';

/** The light gets its look from an animation that a copy doesn't have. */
const NOT_COPIED = '[data-light], .lines-to-press, [role="toolbar"]';

export interface Copy {
  element: HTMLElement;
  /** Fade on their own: lines come late. */
  behind: HTMLElement[];
  /** Of an opened file. */
  cards: HTMLElement[];
}

const all = (inside: Element, selector: string): HTMLElement[] => [
  ...inside.querySelectorAll<HTMLElement>(selector),
];

export function removeAll(elements: readonly Element[]): void {
  elements.forEach((element) => {
    element.remove();
  });
}

export function newLayer(...holds: readonly Element[]): HTMLElement {
  const element = document.createElement('div');

  Object.assign(element.style, { position: 'absolute', inset: '0', transformOrigin: '0 0' });
  element.append(...holds);

  return element;
}

/** Two elements with one id would mix up where the focus goes. */
function copyOf(element: Element, isDeep = true): HTMLElement {
  const copy = element.cloneNode(isDeep) as HTMLElement;

  removeAll(all(copy, NOT_COPIED));
  [copy, ...all(copy, '[id]')].forEach((each) => {
    each.removeAttribute('id');
  });
  copy.removeAttribute(IS_BELOW);

  return copy;
}

/** In copies of all that is around it on the map: much of its look comes from there. */
function asOnMap(copy: HTMLElement, { parentElement }: Element, map: Element): HTMLElement {
  if (parentElement === null) {
    return copy;
  }

  const around = copyOf(parentElement, false);

  around.style.cssText = 'display: contents';
  around.toggleAttribute('data-gives-look', true);
  around.append(copy);

  return parentElement === map ? around : asOnMap(around, parentElement, map);
}

function elementOf({ id, kind }: Piece): Element | null {
  const button = document.getElementById(id);

  switch (kind) {
    case PieceKind.whole:
    case PieceKind.frame:
      return button?.closest(`[data-kind="${BoxKind.group}"]`) ?? null;
    case PieceKind.file:
      return button?.closest(`[data-kind="${BoxKind.file}"]`) ?? button;
    case PieceKind.button:
    case PieceKind.card:
      return button;
  }
}

/** At the right end of its card, which has another width on the way. */
function copyCheckBoxBeside(card: Element): HTMLElement[] {
  const next = card.nextElementSibling;

  if (next?.matches('[data-is-check-box]') !== true) {
    return [];
  }

  const copy = copyOf(next);

  Object.assign(copy.style, {
    left: 'auto',
    right: `${String(BESIDE_CHECK_BOX)}px`,
    top: `calc(50% - ${String(PRESS['press-small'] / 2)}px)`,
  });

  return [copy];
}

/** Fills the piece that it is put in, and has the look that its element on the map has now. */
export function copyFor(piece: Piece, map: Element): Copy | undefined {
  const element = elementOf(piece);

  if (element === null) {
    return undefined;
  }

  const { kind } = piece;
  const copy = copyOf(element);
  const inIt = all(copy, ':scope > :is(button, [role="group"])');

  Object.assign(copy.style, { left: '0', top: '0' });

  if (kind !== PieceKind.whole && kind !== PieceKind.button) {
    Object.assign(copy.style, { width: '100%', height: '100%' });
  }

  if (kind === PieceKind.frame) {
    removeAll(inIt);
  }

  const layer = newLayer(asOnMap(copy, element, map));

  if (kind === PieceKind.card) {
    copy.after(...copyCheckBoxBeside(element));
  }

  return {
    element: layer,
    behind: kind === PieceKind.whole ? [] : all(copy, '[data-is-behind]'),
    cards: kind === PieceKind.file ? inIt : [],
  };
}

/** Lines, words and glow between the boxes, as they are now. */
export function copyBetweenBoxes(map: Element): HTMLElement {
  const copy = copyOf(map, false);

  copy.append(
    ...[...map.children]
      .filter((each) => !each.matches(`[data-kind], ${NOT_COPIED}`))
      .map((each) => copyOf(each)),
  );

  return newLayer(copy);
}
