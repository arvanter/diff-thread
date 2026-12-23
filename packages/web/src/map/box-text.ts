import type { FactKind } from '@diffthread/core/types';
import { amount } from '../amounts.js';
import { nameWords } from '../code-words.js';
import type { ReviewStory } from '../model/stories.js';
import { FACT_WORDS } from '../words.js';
import type { Size } from './card-text.js';
import { cutEnd, nameLines, roomFor } from './fit-text.js';

export interface TitleText {
  /** Before the name, for a part of a file or a component: `template of`. */
  part?: string;
  lines: string[];
  whole: string;
}

export const TITLE_LINE_HEIGHT = 20;
export const SIZE_LINE_HEIGHT = 20;
export const WARNING_LINE_HEIGHT = 24;

export const CLOSED_WIDTH = 340;

const CLOSED_PADDING = 12;
const SIDES_AND_NUMBER = 76;
const TITLE_FONT_SIZE = 14;
const MOST_CLOSED_LINES = 2;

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

export function closedSize(story: ReviewStory, warningKinds: number): Size {
  const { part, lines } = closedTitle(story);
  const titleHeight = (lines.length + (part === undefined ? 0 : 1)) * TITLE_LINE_HEIGHT;

  return {
    width: CLOSED_WIDTH,
    height:
      titleHeight + SIZE_LINE_HEIGHT + warningKinds * WARNING_LINE_HEIGHT + 2 * CLOSED_PADDING,
  };
}
