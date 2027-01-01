import { ChangeKind, FactKind } from '@diffthread/core/types';
import { amount, callersNotLoaded } from '../text/amounts.js';
import { nameWords, pathAndLine } from '../text/code-words.js';
import type { CardFact, CardNotes } from '../model/card-notes.js';
import type { ChangedLines } from '../model/changed-lines.js';
import type { Place } from '../model/places.js';
import { MapNodeKind, type MapNode } from '../model/story-tree.js';
import { visible } from '../text/visible.js';
import { CHANGE_WORDS, FACT_WORDS, SET_ASIDE_CODE_WORDS, SYMBOL_WORDS } from '../text/words.js';
import { SPACE, TEXT } from '../ui/values.js';
import { CIRCLE_LINE_HEIGHT, circleLines, circleTitle, type CircleLine } from './circle-text.js';
import { cutEnd, cutStart, nameLines, roomFor, type CutText } from './fit-text.js';

export const CardMode = { compact: 'compact', detailed: 'detailed' } as const;

export type CardMode = (typeof CardMode)[keyof typeof CardMode];

export const CARD_WORDS: Readonly<Record<CardMode, string>> = {
  [CardMode.compact]: 'Compact',
  [CardMode.detailed]: 'Detailed',
};

export interface Size {
  width: number;
  height: number;
}

export const RowKind = {
  place: 'place',
  change: 'change',
  words: 'words',
  fact: 'fact',
  warning: 'warning',
} as const;

export type RowKind = (typeof RowKind)[keyof typeof RowKind];

export type CardRow =
  | { kind: typeof RowKind.place; place: CutText }
  | { kind: typeof RowKind.change; words: string; lines: ChangedLines }
  | { kind: typeof RowKind.words | typeof RowKind.fact; words: string }
  | { kind: typeof RowKind.warning; words: string; gap?: CutText; circle?: readonly CircleLine[] };

export interface CardText {
  /** On a line above the name, for a part of a file or a component: `template of`. */
  part?: string;
  name: { lines: string[]; whole: string };
  rows: CardRow[];
}

export const NAME_LINE_HEIGHT = TEXT.label.line;

/** Between the edge of a card and its text. */
export const CARD_SIDE = SPACE.inside;

export const ROOM_FOR_DOT = 28;

const WORDS_ROW_HEIGHT = TEXT.caption.line + SPACE.tight;
const CHIP_ROW_HEIGHT = TEXT.caption.line + 2 * SPACE.hair + SPACE.tight;

export const ROW_HEIGHTS: Readonly<Record<RowKind, number>> = {
  [RowKind.place]: WORDS_ROW_HEIGHT,
  [RowKind.change]: WORDS_ROW_HEIGHT,
  [RowKind.words]: WORDS_ROW_HEIGHT,
  [RowKind.fact]: CHIP_ROW_HEIGHT,
  [RowKind.warning]: CHIP_ROW_HEIGHT,
};

const CARDS: Readonly<Record<CardMode, { width: number; padding: number }>> = {
  [CardMode.compact]: { width: 216, padding: SPACE.tight },
  [CardMode.detailed]: { width: 280, padding: SPACE.near },
};

const LOWEST_CARD = TEXT.label.line + TEXT.caption.line + 3 * SPACE.tight;
const SIDES = 2 * CARD_SIDE;
const GAP_WORD_WIDTH = 28;
const ROOM_FOR_GAP_WORDS = GAP_WORD_WIDTH + 2 * SPACE.near + SPACE.tight;
const NAME_FONT_SIZE = TEXT.label.size;
const SMALL_FONT_SIZE = TEXT.caption.size;
const MOST_NAME_LINES = 4;
const MOST_GAPS = 3;

function placeRow(place: Place): CardRow {
  const whole = pathAndLine(place);
  const room = roomFor(CARDS.detailed.width - SIDES, SMALL_FONT_SIZE);

  return { kind: RowKind.place, place: { shown: cutStart(whole, room), whole } };
}

function gapRows(gaps: readonly string[]): CardRow[] {
  const room = roomFor(CARDS.detailed.width - SIDES - ROOM_FOR_GAP_WORDS, SMALL_FONT_SIZE);
  const words = `${FACT_WORDS[FactKind.gap].title}:`;
  const shown = gaps.slice(0, MOST_GAPS).map((text) => {
    const whole = visible(text);

    return { kind: RowKind.warning, words, gap: { shown: cutEnd(whole, room), whole } };
  });
  const left = gaps.length - shown.length;

  return left === 0
    ? shown
    : [...shown, { kind: RowKind.warning, words: `and ${amount(left, 'more gap')}` }];
}

function circleRow({ circles = [] }: CardNotes, mode: CardMode): CardRow {
  return {
    kind: RowKind.warning,
    words: circleTitle(circles.length),
    circle: circleLines(circles, CARDS[mode].width - SIDES),
  };
}

export function factRows(
  { code: { piece }, notes }: MapNode,
  { kind, users }: CardFact,
): CardRow[] {
  const { title } = FACT_WORDS[kind];
  const use = piece?.change.change === ChangeKind.removed ? 'used' : 'use';

  switch (kind) {
    case FactKind.gap:
      return gapRows(notes.gaps);
    case FactKind.callersNotUpdated:
      return [{ kind: RowKind.warning, words: title }];
    case FactKind.circularDependency:
      return [circleRow(notes, CardMode.detailed)];
    case FactKind.noChangedTest:
      return [{ kind: RowKind.fact, words: `${title} imports it` }];
    case FactKind.widelyUsed:
      return [
        {
          kind: RowKind.fact,
          words: users === undefined ? title : `${title}: ${amount(users, 'piece')} ${use} it`,
        },
      ];
  }
}

function stopRows({ stop }: CardNotes): CardRow[] {
  if (stop === undefined) {
    return [];
  }

  const words =
    stop.hiddenCallers === undefined
      ? 'Loading stopped here'
      : callersNotLoaded(stop.hiddenCallers);

  return [{ kind: RowKind.words, words }];
}

function detailRows(node: MapNode, what: CardRow): CardRow[] {
  const {
    code: { place },
    notes,
  } = node;

  return [
    placeRow(place),
    ...(place.isOldCode ? [{ kind: RowKind.words, words: 'in the old code' }] : []),
    what,
    ...notes.facts.flatMap((fact) => factRows(node, fact)),
    ...stopRows(notes),
  ];
}

function rowsOf(node: MapNode, mode: CardMode): CardRow[] {
  const { piece, setAside } = node.code;

  if (node.kind === MapNodeKind.tag) {
    return [{ kind: RowKind.words, words: `in story ${String(piece?.storyNumber)}` }];
  }

  const circles = node.notes.circles === undefined ? [] : [circleRow(node.notes, mode)];

  if (piece === undefined) {
    const words = setAside === undefined ? 'unchanged' : SET_ASIDE_CODE_WORDS[setAside];
    const what = { kind: RowKind.words, words };

    return mode === CardMode.compact ? [what, ...circles] : detailRows(node, what);
  }

  const { change, lines } = piece;
  const words = `${SYMBOL_WORDS[change.kind]}, ${CHANGE_WORDS[change.change]}`;

  return mode === CardMode.compact
    ? circles
    : detailRows(node, { kind: RowKind.change, words, lines });
}

export function cardText(node: MapNode, mode: CardMode): CardText {
  const { part, name: whole } = nameWords(node.code.symbol);
  const room = roomFor(CARDS[mode].width - SIDES - ROOM_FOR_DOT, NAME_FONT_SIZE);

  return {
    ...(part === undefined ? {} : { part }),
    name: { lines: nameLines(whole, room, MOST_NAME_LINES), whole },
    rows: rowsOf(node, mode),
  };
}

export function rowHeight(row: CardRow): number {
  const circle = row.kind === RowKind.warning ? (row.circle ?? []) : [];

  return ROW_HEIGHTS[row.kind] + circle.length * CIRCLE_LINE_HEIGHT;
}

function heightOf(rows: readonly CardRow[]): number {
  return rows.reduce((sum, row) => sum + rowHeight(row), 0);
}

function nameHeight({ part, name }: CardText): number {
  return (name.lines.length + (part === undefined ? 0 : 1)) * NAME_LINE_HEIGHT;
}

export function cardSize(text: CardText, mode: CardMode): Size {
  const { width, padding } = CARDS[mode];
  const height = nameHeight(text) + heightOf(text.rows) + 2 * padding;

  return { width, height: Math.max(LOWEST_CARD, height) };
}

/** Where the circles are on their card, from its top. */
export function circlePlace(
  text: CardText,
  mode: CardMode,
): { top: number; height: number } | undefined {
  const index = text.rows.findIndex((row) => row.kind === RowKind.warning && 'circle' in row);
  const row = text.rows[index];

  return row === undefined
    ? undefined
    : {
        top: CARDS[mode].padding + nameHeight(text) + heightOf(text.rows.slice(0, index)),
        height: rowHeight(row),
      };
}
