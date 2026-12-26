import { amount } from '../text/amounts.js';
import { visible } from '../text/visible.js';
import { PRESS, SIGN, SPACE, STROKE, TEXT } from '../ui/values.js';
import { isUnchanged } from '../model/code-refs.js';
import type { Folder, FolderUse } from '../model/folders.js';
import {
  CLOSED_PADDING,
  CLOSED_WIDTH,
  MOST_CLOSED_LINES,
  SIZE_LINE_HEIGHT,
  TITLE_FONT_SIZE,
  WARNING_LINE_HEIGHT,
  titleHeight,
  type TitleText,
} from './box-text.js';
import type { Size } from './card-text.js';
import { cutStart, pathLines, roomFor, type CutText } from './fit-text.js';

/** One way to say which folder is meant; only the top one has no path of its own. */
export function folderName(path: string): string {
  return path === '' ? 'the top folder' : path;
}

/** Before the name of a folder, when the folders inside it have boxes of their own. */
export const FILES_IN = 'files directly in';

/** What the map by folder must not be taken for. */
export const COVERS_CHANGE =
  'The map covers the change and the code near it, not the whole repository.';

/** Of a button for the links to another folder, and of that with the room around it. */
export const USE_BUTTON_HEIGHT = PRESS['press-small'];
export const USE_ROW_HEIGHT = USE_BUTTON_HEIGHT + SPACE.tight;

/** From the left edge of a box to its title, and to what stands under that. */
export const FOLDER_INDENT = STROKE.frame + SPACE.inside + SIGN['icon-arrow'] + SPACE.near;

export const USE_BUTTON_WIDTH = CLOSED_WIDTH - FOLDER_INDENT - CLOSED_PADDING;

const USE_FONT_SIZE = TEXT.caption.size;
const USE_BUTTON_SIDES = SPACE.near;

/** Between the title of an open box, or the links under it, and its cards. */
const ABOVE_CARDS = SPACE.part;

export function folderTitle({ path, hasFoldersInside }: Folder): TitleText {
  const whole = visible(folderName(path));
  const room = roomFor(CLOSED_WIDTH - FOLDER_INDENT - CLOSED_PADDING, TITLE_FONT_SIZE);

  return {
    ...(hasFoldersInside ? { part: FILES_IN } : {}),
    lines: pathLines(whole, room, MOST_CLOSED_LINES),
    whole,
  };
}

/** For a label, which can't hold the `SourceText` component. */
export function folderLabel({ path, hasFoldersInside }: Folder): string {
  const name = visible(folderName(path));

  if (hasFoldersInside) {
    return `Files directly in ${name}`;
  }

  return path === '' ? 'The top folder' : `Folder ${name}`;
}

/** Of the list of links in a folder's box. */
export function usesLabel({ path, hasFoldersInside }: Folder): string {
  const name = visible(folderName(path));

  return `Folders used by ${hasFoldersInside ? `${FILES_IN} ` : ''}${name}`;
}

export interface UseText {
  /** Before the path of the folder that is used. */
  verb: string;
  path: CutText;
  /** After it. */
  count: string;
}

export function textOfUse({ to, links, isOldUse }: FolderUse): UseText {
  const whole = visible(folderName(to.path));
  const verb = `${isOldUse ? 'Used' : 'Uses'}${to.hasFoldersInside ? ' files in' : ''}`;
  const count = amount(links.length, isOldUse ? 'old link' : 'link');
  const room =
    roomFor(USE_BUTTON_WIDTH - USE_BUTTON_SIDES, USE_FONT_SIZE) - `${verb} : ${count}`.length;

  return { verb, path: { shown: cutStart(whole, room), whole }, count };
}

/** All of a row, of which the path can be cut off. */
export function labelOfUse(use: FolderUse): string {
  const { verb, path, count } = textOfUse(use);

  return `${verb} ${path.whole}: ${count}`;
}

/** What a box says in place of its size when none of its code is in a story. */
export function otherCodeIn({ cards }: Folder): string {
  return cards.every(({ node }) => isUnchanged(node.code))
    ? 'Only unchanged code'
    : 'Only other code';
}

export interface FolderHeights {
  /** To the first link to another folder. */
  toUses: number;
  toCards: number;
  closed: number;
}

export function folderHeights(folder: Folder): FolderHeights {
  const uses = folder.uses.length * USE_ROW_HEIGHT;
  const toUses =
    CLOSED_PADDING +
    titleHeight(folderTitle(folder)) +
    SIZE_LINE_HEIGHT +
    folder.warnings.length * WARNING_LINE_HEIGHT;

  return { toUses, toCards: toUses + uses + ABOVE_CARDS, closed: toUses + uses + CLOSED_PADDING };
}

/** The room of its title, at the height of which the lines of other folders end. */
export function titleSize(folder: Folder): Size {
  return { width: CLOSED_WIDTH, height: folderHeights(folder).toUses };
}
