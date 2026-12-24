import { nodesOf, type Folder, type FolderUse } from '../model/folders.js';
import type { MapNode } from '../model/story-tree.js';
import { CLOSED_WIDTH } from './box-text.js';
import type { Size } from './card-text.js';
import {
  FOLDER_INDENT,
  USE_BUTTON_HEIGHT,
  USE_BUTTON_WIDTH,
  USE_ROW_HEIGHT,
  folderHeights,
  titleSize,
} from './folder-text.js';
import {
  drawFacing,
  placeCards,
  placeRows,
  sizeAround,
  type Box,
  type Drawing,
  type PlacedBox,
} from './layout.js';

/** Counts from the corner of the folder's box, as its cards do. */
export interface PlacedUse extends Box {
  use: FolderUse;
}

export interface PlacedFolder extends PlacedBox {
  folder: Folder;
  uses: PlacedUse[];
}

/** From the row for a use to the folder it leads to; counts from the corner of the map. */
export interface UseLine extends Drawing {
  use: FolderUse;
}

export interface FolderLayout extends Size {
  folders: PlacedFolder[];
  lines: UseLine[];
}

export interface FolderSizes {
  isOpen: (folder: Folder) => boolean;
  ofCard: (node: MapNode) => Size;
}

type SizedFolder = Omit<PlacedFolder, 'x' | 'y'>;

/** Between boxes, where the lines from one to another can be seen. */
const FOLDER_GAP = 72;

/** Of three closed boxes. */
const ROW_WIDTH = 3 * CLOSED_WIDTH + 2 * FOLDER_GAP;

function sizedFolder(folder: Folder, { isOpen, ofCard }: FolderSizes): SizedFolder {
  const { toUses, toCards, closed } = folderHeights(folder);
  const uses = folder.uses.map((use, index) => ({
    use,
    x: FOLDER_INDENT,
    y: toUses + index * USE_ROW_HEIGHT,
    width: USE_BUTTON_WIDTH,
    height: USE_BUTTON_HEIGHT,
  }));

  if (!isOpen(folder)) {
    return { folder, uses, isOpen: false, cards: [], width: CLOSED_WIDTH, height: closed };
  }

  const cards = placeCards(nodesOf(folder), ofCard, toCards);

  return { folder, uses, isOpen: true, cards, ...sizeAround(cards, CLOSED_WIDTH) };
}

/** As many next to each other as there is room for, whether they are open or closed. */
function rowsOf(folders: readonly SizedFolder[]): SizedFolder[][] {
  const rows: SizedFolder[][] = [];
  let left = 0;

  for (const folder of folders) {
    const row = rows.at(-1);

    if (row !== undefined && left + folder.width <= ROW_WIDTH) {
      row.push(folder);
    } else {
      rows.push([folder]);
      left = 0;
    }

    left += folder.width + FOLDER_GAP;
  }

  return rows;
}

function linesBetween(folders: readonly PlacedFolder[]): UseLine[] {
  const boxOf = new Map(folders.map((placed) => [placed.folder, placed]));

  return folders.flatMap(({ x, y, uses }) =>
    uses.flatMap(({ use, ...row }) => {
      const to = boxOf.get(use.to);

      if (to === undefined) {
        return [];
      }

      const { line, head } = drawFacing(
        { ...row, x: x + row.x, y: y + row.y },
        { ...titleSize(use.to), x: to.x, y: to.y, width: to.width },
      );

      return [{ use, line, head }];
    }),
  );
}

export function folderLayoutOf(folders: readonly Folder[], sizes: FolderSizes): FolderLayout {
  const sized = folders.map((folder) => sizedFolder(folder, sizes));
  const { boxes, ...size } = placeRows(rowsOf(sized), FOLDER_GAP);

  return { folders: boxes, lines: linesBetween(boxes), ...size };
}
