import type { FileGroup, GroupFile } from '../../model/file-groups.js';
import { SPACE, TEXT } from '../../ui/values.js';
import { CardMode, type Size } from '../card-text.js';
import { widthOf, widthOfWords } from '../fit-text.js';
import type { Box } from '../layout.js';
import type { FileNameOf } from './file-names.js';
import { groupTitle } from './group-text.js';

export interface SizeInColumns extends Size {
  /** How many columns its files are in; the last ones can be empty. */
  columns: number;
}

/** As wide as the smallest dot. */
export const RING = 12;

const MOST_COLUMNS = 3;
const BETWEEN_FILES = SPACE.near;
const BOX_SIDE = SPACE.inside;

const FILE_HEIGHTS: Readonly<Record<CardMode, number>> = {
  [CardMode.compact]: TEXT.label.line + 2 * SPACE.tight,
  [CardMode.detailed]: TEXT.label.line + TEXT.caption.line + 2 * SPACE.tight,
};

const ROOM_FOR_RING = RING + SPACE.tight;
const ROOM_FOR_WARNINGS = SPACE.near + widthOf('99', TEXT.caption.size) + ROOM_FOR_RING;
const ROOM_FOR_CARDS = widthOfWords('999 cards', TEXT.caption.size);
const ROOM_FOR_WORDS_OF_BOX = 84;

function compactWidth(name: string, { cardsWithWarning }: GroupFile): number {
  return (
    widthOf(name, TEXT.label.size) +
    3 * SPACE.near +
    SPACE.apart +
    (cardsWithWarning === 0 ? 0 : ROOM_FOR_RING)
  );
}

function detailedWidth(name: string, { lines, cardsWithWarning }: GroupFile): number {
  const changed = widthOf(`+${String(lines.added)} −${String(lines.removed)}`, TEXT.caption.size);

  return Math.max(
    widthOf(name, TEXT.label.size) + 2 * SPACE.near,
    ROOM_FOR_CARDS + changed + 3 * SPACE.near + (cardsWithWarning === 0 ? 0 : ROOM_FOR_WARNINGS),
  );
}

const FILE_WIDTHS: Readonly<Record<CardMode, (name: string, file: GroupFile) => number>> = {
  [CardMode.compact]: compactWidth,
  [CardMode.detailed]: detailedWidth,
};

function titleWidth(group: FileGroup): number {
  const { part, name } = groupTitle(group);
  const title = part === undefined ? name.shown : `${part} ${name.shown}`;

  return widthOf(title, TEXT.body.size) + 2 * BOX_SIDE + SPACE.apart + ROOM_FOR_WORDS_OF_BOX;
}

/** One line higher for the files on their own, which have `NO_LINK_FOUND` below their title. */
function titleStripHeight({ namedAfter }: FileGroup): number {
  return 2 * SPACE.inside + TEXT.body.line + (namedAfter === undefined ? TEXT.caption.line : 0);
}

function gridOf(files: number, columns: number): { rows: number; filled: number } {
  const rows = Math.ceil(files / columns);

  return { rows, filled: Math.ceil(files / rows) };
}

function mostColumns({ namedAfter, files }: FileGroup): number {
  return namedAfter === undefined ? files.length : Math.min(MOST_COLUMNS, files.length);
}

/**
 * With its files in one column, in two and in three, but never more columns than files. The files
 * on their own can be hundreds, so they can have any number of columns.
 */
export function boxSizes(group: FileGroup, nameOf: FileNameOf, mode: CardMode): SizeInColumns[] {
  const { files } = group;
  const widest = Math.max(...files.map((file) => FILE_WIDTHS[mode](nameOf(file.path), file)));

  return Array.from({ length: mostColumns(group) }, (_, index) => {
    const columns = index + 1;
    const { rows, filled } = gridOf(files.length, columns);

    return {
      columns,
      width: Math.max(
        titleWidth(group),
        filled * widest + (filled - 1) * BETWEEN_FILES + 2 * BOX_SIDE,
      ),
      height:
        titleStripHeight(group) +
        rows * FILE_HEIGHTS[mode] +
        (rows - 1) * BETWEEN_FILES +
        SPACE.inside,
    };
  });
}

/** Where each file is in its box, from the corner of that; together they fill its width. */
export function filePlaces(
  group: FileGroup,
  { width, columns }: Pick<SizeInColumns, 'width' | 'columns'>,
  mode: CardMode,
): Box[] {
  const { rows, filled } = gridOf(group.files.length, columns);
  const fileWidth = (width - 2 * BOX_SIDE - (filled - 1) * BETWEEN_FILES) / filled;
  const height = FILE_HEIGHTS[mode];

  return group.files.map((_, index) => ({
    x: BOX_SIDE + Math.floor(index / rows) * (fileWidth + BETWEEN_FILES),
    y: titleStripHeight(group) + (index % rows) * (height + BETWEEN_FILES),
    width: fileWidth,
    height,
  }));
}
