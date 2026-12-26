import type { FactKind } from '@diffthread/core/types';
import { amount } from '../text/amounts.js';
import { nameWords } from '../text/code-words.js';
import type { ReviewStory } from '../model/stories.js';
import type { MapNode } from '../model/story-tree.js';
import { FACT_WORDS } from '../text/words.js';
import { PRESS, SIGN, SPACE, STROKE, TEXT } from '../ui/values.js';
import type { Size } from './card-text.js';
import { cutEnd, nameLines, roomFor, widthOf } from './fit-text.js';

export interface TitleText {
  /** Before the name, for a part of a file or a component: `template of`. */
  part?: string;
  lines: string[];
  whole: string;
}

export const TITLE_LINE_HEIGHT = TEXT.body.line;
export const SIZE_LINE_HEIGHT = TEXT.label.line;
export const WARNING_LINE_HEIGHT = TEXT.caption.line + 2 * SPACE.hair + SPACE.tight;

const PATH_WORD_WIDTH = 30;

export const PATH_BUTTON_SIZE: Size = {
  width: PATH_WORD_WIDTH + 2 * SPACE.near + 2 * STROKE.frame,
  height: PRESS['press-small'],
};

/** What the button for the path of a story takes from the room for its title. */
export const PATH_BUTTON_ROOM = PATH_BUTTON_SIZE.width + SPACE.near;

export const CLOSED_WIDTH = 340;
export const CLOSED_PADDING = SPACE.inside;
export const TITLE_FONT_SIZE = TEXT.body.size;

/** Of the title of a closed box. */
export const MOST_CLOSED_LINES = 2;

const LONGEST_NUMBER = '999 ';
const SIDES_AND_NUMBER =
  2 * SPACE.inside +
  SIGN['icon-arrow'] +
  SPACE.near +
  Math.round(widthOf(LONGEST_NUMBER, TITLE_FONT_SIZE));

function titleRoom(width: number): number {
  return roomFor(width - SIDES_AND_NUMBER, TITLE_FONT_SIZE);
}

function titleOf(
  { first }: ReviewStory,
  linesOf: (name: string, part: string) => string[],
): TitleText {
  const { part, name: whole } = nameWords(first.change.symbol);

  return part === undefined
    ? { lines: linesOf(whole, ''), whole }
    : { part, lines: linesOf(whole, `${part} `), whole };
}

export function closedTitle(story: ReviewStory): TitleText {
  return titleOf(story, (name) => nameLines(name, titleRoom(CLOSED_WIDTH), MOST_CLOSED_LINES));
}

export function openTitle(story: ReviewStory, width: number): TitleText {
  return titleOf(story, (name, part) => [cutEnd(name, titleRoom(width) - part.length)]);
}

/** `Gap: on 3 cards` */
export function cardsWith(kind: FactKind, count: number): string {
  return `${FACT_WORDS[kind].title}: on ${count === 0 ? 'no card' : amount(count, 'card')}`;
}

/** `1 of 2 pieces on the path`; without a count, only code between the pieces is on it. */
export function whatIsOnPath(
  count: number | undefined,
  { pieces, nodes }: Pick<ReviewStory, 'pieces'> & { nodes: readonly MapNode[] },
): string {
  if (count !== undefined) {
    return `${String(count)} of ${amount(pieces.length, 'piece')} on the path`;
  }

  return nodes.some(({ code }) => code.setAside !== undefined)
    ? 'Other code on the path'
    : 'Unchanged code on the path';
}

function raiseToMiddleOf(lineHeight: number): number {
  return (PATH_BUTTON_SIZE.height - lineHeight) / 2;
}

/** Where the button for the path of a story is in its box: beside its title, or its size when closed. */
export function pathButtonPlace(
  story: ReviewStory,
  { width, isOpen }: { width: number; isOpen: boolean },
): { left: number; top: number } {
  const atEdge = width - PATH_BUTTON_ROOM;
  const { part, whole } = openTitle(story, width);
  const title = part === undefined ? whole : `${part} ${whole}`;

  return {
    left: isOpen ? Math.min(atEdge, SIDES_AND_NUMBER + widthOf(title, TITLE_FONT_SIZE)) : atEdge,
    top: isOpen
      ? CLOSED_PADDING - raiseToMiddleOf(TITLE_LINE_HEIGHT)
      : CLOSED_PADDING + titleHeight(closedTitle(story)) - raiseToMiddleOf(SIZE_LINE_HEIGHT),
  };
}

export function titleHeight({ part, lines }: TitleText): number {
  return (lines.length + (part === undefined ? 0 : 1)) * TITLE_LINE_HEIGHT;
}

export function closedSize(story: ReviewStory, warningKinds: number): Size {
  return {
    width: CLOSED_WIDTH,
    height:
      titleHeight(closedTitle(story)) +
      SIZE_LINE_HEIGHT +
      warningKinds * WARNING_LINE_HEIGHT +
      2 * CLOSED_PADDING,
  };
}
