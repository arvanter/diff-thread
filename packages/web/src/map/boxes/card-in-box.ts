import { FactKind } from '@diffthread/core/types';
import type { UsersOf } from '../../model/card-links.js';
import type { CardNotes } from '../../model/card-notes.js';
import type { ChangedLines } from '../../model/changed-lines.js';
import { isRemoved, type CodeRef } from '../../model/code-refs.js';
import { hasWarning } from '../../model/map-facts.js';
import type { PlacedCode } from '../../model/placed-code.js';
import { amount, numberInWords } from '../../text/amounts.js';
import { kindInWords } from '../../text/code-words.js';
import { SHORT_FACT_WORDS } from '../../text/words.js';
import { CardKind } from '../../ui/frame.js';
import { PRESS, SPACE, TEXT } from '../../ui/values.js';
import { CardMode } from '../card-text.js';
import { widthOf, widthOfWords } from '../fit-text.js';
import { ROOM_FOR_RING, widthOfLines } from './box-sizes.js';
import { codeTitle, titleInWords, type GroupTitle } from './group-text.js';

export const DetailKind = { words: 'words', lines: 'lines' } as const;

export type DetailKind = (typeof DetailKind)[keyof typeof DetailKind];

export type CardDetail =
  | { kind: typeof DetailKind.words; words: string }
  | { kind: typeof DetailKind.lines; lines: ChangedLines };

type KindInBox = Exclude<CardKind, typeof CardKind.tag>;

export interface CardInBox {
  card: PlacedCode;
  title: GroupTitle;
  /** Unchanged is all code that no story shows. */
  kind: KindInBox;
  hasWarning: boolean;
  /** The second row, which only a detailed card has. */
  details: CardDetail[];
}

const BESIDE_NAME = 2 * SPACE.near;
const BESIDE_DETAILS = 3 * SPACE.near;

function kindOf(code: CodeRef): KindInBox {
  if (code.piece === undefined) {
    return CardKind.unchanged;
  }

  return isRemoved(code) ? CardKind.removed : CardKind.changed;
}

function markWords({ facts, gaps }: CardNotes): string[] {
  return facts.flatMap(({ kind }) => {
    if (kind === FactKind.widelyUsed) {
      return [];
    }

    const words = SHORT_FACT_WORDS[kind];

    return [kind === FactKind.gap ? amount(Math.max(1, gaps.length), words) : words];
  });
}

export function cardInBox(card: PlacedCode, usersOf: UsersOf): CardInBox {
  const { code, notes } = card.node;
  const users = usersOf(card);
  const wordsOf = (words: string): CardDetail => ({ kind: DetailKind.words, words });

  return {
    card,
    title: codeTitle(code.symbol),
    kind: kindOf(code),
    hasWarning: hasWarning(card.node),
    details: [
      wordsOf(kindInWords(code)),
      ...(code.piece === undefined ? [] : [{ kind: DetailKind.lines, lines: code.piece.lines }]),
      ...(users === 0 ? [] : [wordsOf(`used by ${numberInWords(users)}`)]),
      ...markWords(notes).map(wordsOf),
    ],
  };
}

function detailWidth(detail: CardDetail): number {
  return detail.kind === DetailKind.lines
    ? widthOfLines(detail.lines)
    : widthOfWords(detail.words, TEXT.caption.size);
}

function detailsWidth(details: readonly CardDetail[]): number {
  const afterKind = details.filter(({ kind }) => kind === DetailKind.words).length - 1;

  return details.reduce(
    (sum, detail) => sum + detailWidth(detail),
    BESIDE_DETAILS + afterKind * SPACE.near,
  );
}

export function cardWidth({ title, kind, hasWarning, details }: CardInBox, mode: CardMode): number {
  const name = widthOf(titleInWords(title), TEXT.label.size) + BESIDE_NAME;
  const forCheckBox = kind === CardKind.unchanged ? 0 : PRESS['press-small'];
  const rows =
    mode === CardMode.compact
      ? name + (hasWarning ? ROOM_FOR_RING : 0)
      : Math.max(name + ROOM_FOR_RING, detailsWidth(details));

  return rows + forCheckBox;
}
