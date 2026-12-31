import { FactKind } from '@diffthread/core/types';
import type { UsersOf } from '../../model/card-links.js';
import type { CardNotes } from '../../model/card-notes.js';
import type { ChangedLines } from '../../model/changed-lines.js';
import { isRemoved, type CodeRef } from '../../model/code-refs.js';
import { WARNING_KINDS } from '../../model/facts.js';
import { hasWarning } from '../../model/map-facts.js';
import type { PlacedCode } from '../../model/placed-code.js';
import { amount, amountOfLines, numberInWords } from '../../text/amounts.js';
import { kindInWords, nameInWords } from '../../text/code-words.js';
import { visible } from '../../text/visible.js';
import { SHORT_FACT_WORDS, REFERENCE_WORDS } from '../../text/words.js';
import { CardKind, type FrameLook } from '../../ui/frame.js';
import { PRESS, SPACE, TEXT } from '../../ui/values.js';
import { CardMode } from '../card-text.js';
import { widthOf, widthOfWords } from '../fit-text.js';
import { ROOM_FOR_RING, widthOfLines } from './box-sizes.js';
import { codeTitle, lookWords, titleInWords, type GroupTitle } from './group-text.js';

export const DetailKind = { words: 'words', lines: 'lines' } as const;

export type DetailKind = (typeof DetailKind)[keyof typeof DetailKind];

export type CardDetail =
  | { kind: typeof DetailKind.words; words: string; isWarning: boolean }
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

const ofWords = (words: string, isWarning = false): CardDetail => ({
  kind: DetailKind.words,
  words,
  isWarning,
});

function marksOf({ facts, gaps }: CardNotes): CardDetail[] {
  return facts.flatMap(({ kind }) => {
    if (kind === FactKind.widelyUsed) {
      return [];
    }

    const words = SHORT_FACT_WORDS[kind];

    return [
      ofWords(
        kind === FactKind.gap ? amount(Math.max(1, gaps.length), words) : words,
        WARNING_KINDS.includes(kind),
      ),
    ];
  });
}

export function cardInBox(card: PlacedCode, usersOf: UsersOf): CardInBox {
  const { code, notes } = card.node;
  const users = usersOf(card);

  return {
    card,
    title: codeTitle(code.symbol),
    kind: kindOf(code),
    hasWarning: hasWarning(card.node),
    details: [
      ofWords(kindInWords(code)),
      ...(code.piece === undefined ? [] : [{ kind: DetailKind.lines, lines: code.piece.lines }]),
      ...(users === 0 ? [] : [ofWords(`${REFERENCE_WORDS.in} ${numberInWords(users)}`)]),
      ...marksOf(notes),
    ],
  };
}

/** For a screen reader. */
export function labelInBox({ card, details }: CardInBox, mode: CardMode, look: FrameLook): string {
  const said = details.flatMap((detail) => {
    if (detail.kind === DetailKind.words) {
      return [detail.words];
    }

    return mode === CardMode.detailed ? [amountOfLines(detail.lines)] : [];
  });

  return [
    nameInWords(card.node.code.symbol),
    visible(card.filePath),
    ...said,
    ...lookWords(look),
  ].join(', ');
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
