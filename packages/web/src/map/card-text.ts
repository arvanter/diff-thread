import { ChangeKind, FactKind } from '@diffthread/core/types';
import { amount } from '../amounts.js';
import { nameWords, pathAndLine } from '../code-words.js';
import type { CardFact, CardNotes } from '../model/card-notes.js';
import type { ChangedLines } from '../model/changed-lines.js';
import type { Place } from '../model/places.js';
import { MapNodeKind, type MapNode } from '../model/story-tree.js';
import { visible } from '../visible.js';
import { CHANGE_WORDS, FACT_WORDS, SET_ASIDE_CODE_WORDS, SYMBOL_WORDS } from '../words.js';
import { cutEnd, cutStart, nameLines, roomFor } from './fit-text.js';

export const CardMode = { compact: 'compact', detailed: 'detailed' } as const;

export type CardMode = (typeof CardMode)[keyof typeof CardMode];

export interface Size {
  width: number;
  height: number;
}

export interface CutText {
  shown: string;
  whole: string;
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
  | { kind: typeof RowKind.warning; words: string; gap?: CutText };

export interface CardText {
  /** On a line above the name, for a part of a file or a component: `template of`. */
  part?: string;
  name: { lines: string[]; whole: string };
  rows: CardRow[];
}

export const NAME_LINE_HEIGHT = 18;

export const ROW_HEIGHTS: Readonly<Record<RowKind, number>> = {
  [RowKind.place]: 18,
  [RowKind.change]: 20,
  [RowKind.words]: 18,
  [RowKind.fact]: 24,
  [RowKind.warning]: 24,
};

const CARDS: Readonly<Record<CardMode, { width: number; padding: number }>> = {
  [CardMode.compact]: { width: 216, padding: 6 },
  [CardMode.detailed]: { width: 280, padding: 10 },
};

const LOWEST_CARD = 48;
const SIDES = 24;
const ROOM_FOR_DOT = 28;
const ROOM_FOR_GAP_WORDS = 48;
const NAME_FONT_SIZE = 13;
const SMALL_FONT_SIZE = 12;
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

export function factRows(
  { code: { piece }, notes }: MapNode,
  { kind, count, users }: CardFact,
): CardRow[] {
  const { title } = FACT_WORDS[kind];
  const use = piece?.change.change === ChangeKind.removed ? 'used' : 'use';

  switch (kind) {
    case FactKind.gap:
      return gapRows(notes.gaps);
    case FactKind.callersNotUpdated:
      return [{ kind: RowKind.warning, words: title }];
    case FactKind.circularDependency:
      return [
        {
          kind: RowKind.warning,
          words:
            count === 1 ? title : amount(count, 'circular dependency', 'circular dependencies'),
        },
      ];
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
      : `${amount(stop.hiddenCallers, 'more caller was', 'more callers were')} not loaded`;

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

  if (piece === undefined) {
    const words = setAside === undefined ? 'unchanged' : SET_ASIDE_CODE_WORDS[setAside];
    const what = { kind: RowKind.words, words };

    return mode === CardMode.compact ? [what] : detailRows(node, what);
  }

  const { change, lines } = piece;
  const words = `${SYMBOL_WORDS[change.kind]}, ${CHANGE_WORDS[change.change]}`;

  return mode === CardMode.compact ? [] : detailRows(node, { kind: RowKind.change, words, lines });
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

export function cardSize({ part, name, rows }: CardText, mode: CardMode): Size {
  const { width, padding } = CARDS[mode];
  const nameHeight = (name.lines.length + (part === undefined ? 0 : 1)) * NAME_LINE_HEIGHT;
  const rowsHeight = rows.reduce((sum, { kind }) => sum + ROW_HEIGHTS[kind], 0);

  return { width, height: Math.max(LOWEST_CARD, nameHeight + rowsHeight + 2 * padding) };
}
