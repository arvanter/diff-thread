import { getChangedCards } from '../../model/reviewed.js';
import { formatCount, numberInWords } from '../../text/amounts.js';
import { PRESS, SPACE, TEXT } from '../../ui/values.js';
import type { CardMode, Size } from '../card-text.js';
import { widthOf } from '../fit-text.js';
import type { Box } from '../layout.js';
import { ROOM_FOR_RING, ROW_HEIGHTS } from './box-sizes.js';
import { cardWidth, type CardInBox } from './card-in-box.js';

export interface FileContent {
  name: string;
  /** In reading order. */
  cards: readonly CardInBox[];
}

export interface FileShape extends Size {
  /** How many columns its cards are in. */
  columns: number;
}

/** Counts from the corner of its file. */
export interface PlacedCardInBox extends Readonly<Box> {
  readonly content: CardInBox;
}

const MOST_COLUMNS = 8;
const MOST_SHAPES = 5;
const BETWEEN_CARDS = SPACE.tight;
const BETWEEN_COLUMNS = SPACE.near;
const FILE_SIDE = SPACE.near;
const TITLE_HEIGHT = TEXT.label.line + 2 * SPACE.near;

const CHECK_BOX = PRESS['press-small'];

/** Between a check box and the right end of its card. */
export const BESIDE_CHECK_BOX = SPACE.hair;

const rowsIn = ({ cards }: FileContent, columns: number): number =>
  Math.ceil(cards.length / columns);

/** What the name in the title of an opened file needs, with the room around it. */
export function fileNameWidth(name: string): number {
  return Math.ceil(widthOf(name, TEXT.label.size)) + 2 * FILE_SIDE;
}

/** For its numbers at their longest, its ring and its check box, so that no mark changes its size. */
function getRoomForNumbers({ cards }: FileContent): number {
  const all = getChangedCards(cards.map(({ card }) => card)).length;
  const counts = [
    numberInWords(cards.length),
    ...(all > 1 ? [formatCount({ count: all - 1, all })] : []),
  ];

  return (
    SPACE.near +
    Math.max(...counts.map((count) => widthOf(count, TEXT.caption.size))) +
    (cards.some(({ hasWarning }) => hasWarning) ? ROOM_FOR_RING : 0) +
    (all > 0 ? SPACE.near + CHECK_BOX : 0)
  );
}

/** At the right end of a card, or of the title of an opened file. */
export function placeCheckBox({ x, y, width, height }: Box, isOnCard: boolean): Box {
  return {
    x: x + width - (isOnCard ? BESIDE_CHECK_BOX : FILE_SIDE) - CHECK_BOX,
    y: y + (height - CHECK_BOX) / 2,
    width: CHECK_BOX,
    height: CHECK_BOX,
  };
}

/** With its cards in one column, and in more as long as that makes it lower. */
export function fileShapes(file: FileContent, mode: CardMode): FileShape[] {
  const { name, cards } = file;
  const title = fileNameWidth(name) + Math.ceil(getRoomForNumbers(file));
  const widest = Math.ceil(Math.max(...cards.map((card) => cardWidth(card, mode))));

  return Array.from({ length: Math.min(MOST_COLUMNS, cards.length) }, (_, index) => index + 1)
    .filter((columns) => columns === 1 || rowsIn(file, columns) < rowsIn(file, columns - 1))
    .slice(0, MOST_SHAPES)
    .map((columns) => ({
      columns,
      width: Math.max(title, columns * widest + (columns - 1) * BETWEEN_COLUMNS + 2 * FILE_SIDE),
      height:
        TITLE_HEIGHT +
        rowsIn(file, columns) * (ROW_HEIGHTS[mode] + BETWEEN_CARDS) -
        BETWEEN_CARDS +
        FILE_SIDE,
    }));
}

/** Down one column and then the next; together they fill the width of the file. */
export function cardPlaces(
  file: FileContent,
  { width, columns }: Pick<FileShape, 'width' | 'columns'>,
  mode: CardMode,
): PlacedCardInBox[] {
  const rows = rowsIn(file, columns);
  const cardsWidth = (width - 2 * FILE_SIDE - (columns - 1) * BETWEEN_COLUMNS) / columns;
  const height = ROW_HEIGHTS[mode];

  return file.cards.map((content, index) => ({
    content,
    x: FILE_SIDE + Math.floor(index / rows) * (cardsWidth + BETWEEN_COLUMNS),
    y: TITLE_HEIGHT + (index % rows) * (height + BETWEEN_CARDS),
    width: cardsWidth,
    height,
  }));
}
