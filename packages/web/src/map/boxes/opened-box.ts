import type { LinkedCards, UsersOf } from '../../model/card-links.js';
import type { FileGroup, GroupFile } from '../../model/file-groups.js';
import { fileLinks, type FileLink } from '../../model/group-links.js';
import { CardMode, type Size } from '../card-text.js';
import { BOX_SIDE, openedTitleWidth, titleStripHeight } from './box-sizes.js';
import { cardInBox } from './card-in-box.js';
import { sizeOnGrid, type Gaps } from './columns.js';
import type { FileNameOf } from './file-names.js';
import { cardPlaces, fileShapes, type FileContent, type FileShape } from './file-shapes.js';
import {
  forBothCards,
  placeThings,
  type Arranged,
  type FileLine,
  type InColumns,
  type PlacedFile,
} from './group-layout.js';
import { ofBox, type Point } from './lane-grid.js';

/** Between the files of a box, which stand closer than the boxes of the map. */
const GAPS_INSIDE: Gaps = { across: 84, down: 72 };

/** Its files and lines count from its corner. */
export interface OpenedBox extends Readonly<Size> {
  /** In the order of the group. */
  readonly files: readonly PlacedFile[];
  readonly lines: readonly FileLine[];
}

interface OpenedFile extends FileContent {
  file: GroupFile;
}

/** What is the same for all boxes of a map. */
export interface OnTheMap {
  /** Those of other boxes too. */
  links: readonly LinkedCards[];
  nameOf: FileNameOf;
  usersOf: UsersOf;
}

interface BoxToPlace {
  group: FileGroup;
  links: readonly FileLink[];
  files: readonly OpenedFile[];
}

function place(
  { group, links, files }: BoxToPlace,
  mode: CardMode,
  kept: Partial<Arranged>,
): InColumns<OpenedBox> {
  const shapes = new Map(files.map((opened) => [opened.file, fileShapes(opened, mode)]));
  const shapesOf = (file: GroupFile): readonly FileShape[] => shapes.get(file) ?? [];
  const { boxes, lines, ...area } = placeThings({ things: group.files, links }, shapesOf, {
    gaps: GAPS_INSIDE,
    ...kept,
  });
  const top = titleStripHeight(group);
  const size = sizeOnGrid({
    width: Math.max(openedTitleWidth(group), area.width + 2 * BOX_SIDE),
    height: top + area.height + BOX_SIDE,
  });
  const left = (size.width - area.width) / 2;
  const inBox = <Place extends Point>(at: Place): Place => ({
    ...at,
    x: at.x + left,
    y: at.y + top,
  });

  const placedFile = (opened: OpenedFile, index: number): PlacedFile => {
    const { shape, ...box } = ofBox(boxes, index);
    const { columns: ofCards } = ofBox(shapesOf(opened.file), shape);

    return {
      file: opened.file,
      name: opened.name,
      ...inBox(box),
      cards: cardPlaces(opened, { width: box.width, columns: ofCards }, mode),
    };
  };

  return {
    columns: area.columns,
    layout: {
      files: files.map(placedFile),
      lines: lines.map((line, i) => ({
        ...line,
        link: ofBox(links, i),
        points: line.points.map(inBox),
      })),
      ...size,
    },
  };
}

function openedFiles(
  { files }: FileGroup,
  { nameOf, usersOf }: Pick<OnTheMap, 'nameOf' | 'usersOf'>,
): OpenedFile[] {
  return files.map((file) => ({
    file,
    name: nameOf(file.path),
    cards: file.cards.map((card) => cardInBox(card, usersOf)),
  }));
}

/** Of the files of a box with compact cards, each in its smallest shape. */
export function smallestArea(group: FileGroup, onTheMap: OnTheMap): number {
  const areas = openedFiles(group, onTheMap).map((file) =>
    Math.min(...fileShapes(file, CardMode.compact).map(({ width, height }) => width * height)),
  );

  return areas.reduce((sum, area) => sum + area, 0);
}

/** A box with all its files opened, wherever it stands on the map. */
export function openedBox(group: FileGroup, onTheMap: OnTheMap): (mode: CardMode) => OpenedBox {
  const toPlace: BoxToPlace = {
    group,
    links: fileLinks(group, onTheMap.links),
    files: openedFiles(group, onTheMap),
  };

  const inside = forBothCards((mode, kept) => place(toPlace, mode, kept));

  return (mode) => inside(mode).layout;
}
