import type { FileGroup, GroupFile } from '../../model/file-groups.js';
import type { FileLink, GroupLink, LinkBetween } from '../../model/group-links.js';
import type { PlacedCode } from '../../model/placed-code.js';
import type { GroupedFiles } from '../../model/review.js';
import { getChangedCards } from '../../model/reviewed.js';
import { CardMode, type Size } from '../card-text.js';
import type { Box } from '../layout.js';
import type { BoxLink } from './arrangement-cost.js';
import type { BoxLine } from './box-lines.js';
import { boxSizes, filePlaces, placeSquaresInFile } from './box-sizes.js';
import {
  placeInRows,
  placeWithoutLine,
  rowsToKeep,
  type RowsToKeep,
} from './boxes-without-line.js';
import type { Columns } from './columns.js';
import { fileNames, type FileNameOf } from './file-names.js';
import type { PlacedCardInBox } from './file-shapes.js';
import { ofBox, type Point } from './lane-grid.js';
import { placeLinkedBoxes, type PlacingOptions, type ShapedBox } from './linked-boxes.js';
import { areaOf } from './map-area.js';
import { once } from './once.js';
import { withRoomForWords } from './room-for-words.js';

/** Counts from the corner of its box. */
export interface PlacedFile extends Readonly<Box> {
  readonly file: GroupFile;
  readonly name: string;
  /** Only in an opened box. */
  readonly cards?: readonly PlacedCardInBox[];
  /** Only in a closed box: one for each changed card, counted from the corner of the file. */
  readonly squares?: readonly Readonly<Box>[];
}

/** Runs from the first of the two that it links to the second. */
interface PlacedLine<Link> extends Readonly<Omit<BoxLine, 'points'>> {
  readonly points: readonly Readonly<Point>[];
  readonly link: Link;
}

export type GroupLine = PlacedLine<GroupLink>;

/** Counts from the corner of its box. */
export type FileLine = PlacedLine<FileLink>;

export interface PlacedGroup extends Readonly<Box> {
  readonly group: FileGroup;
  readonly files: readonly PlacedFile[];
  /** Only in an opened box. */
  readonly lines?: readonly FileLine[];
}

/** Begins at 0 with its boxes and lines. */
export interface GroupLayout extends Readonly<Size> {
  /** In the order of the groups. */
  readonly groups: readonly PlacedGroup[];
  /** In the order of the links. */
  readonly lines: readonly GroupLine[];
}

export function isOpenBox({ lines }: PlacedGroup): boolean {
  return lines !== undefined;
}

export function isOpened({ groups }: GroupLayout, group: FileGroup): boolean {
  return groups.some((placed) => placed.group === group && isOpenBox(placed));
}

/** None for a card that isn't in the file, for unchanged code, and in an opened box. */
export function findSquare(
  { file, squares = [] }: PlacedFile,
  card: PlacedCode,
): Readonly<Box> | undefined {
  return squares[getChangedCards(file.cards).indexOf(card)];
}

/** Those between its boxes, and then those in each opened box. */
export function linesOn({ groups, lines }: GroupLayout): (GroupLine | FileLine)[] {
  return [...lines, ...groups.flatMap((placed) => placed.lines ?? [])];
}

/** Where a line meets one of its two boxes, or of its two files. */
export function endAt(
  { points, link }: GroupLine | FileLine,
  end: FileGroup | GroupFile,
): Readonly<Point> {
  return (link.first === end ? points[0] : points.at(-1)) ?? { x: 0, y: 0 };
}

export type GroupedBoxes = Pick<GroupedFiles, 'groups' | 'links'>;

export interface GroupsToPlace extends GroupedBoxes {
  nameOf: FileNameOf;
}

interface LinkedThings<Thing> {
  things: readonly Thing[];
  links: readonly LinkBetween<Thing>[];
}

/** What every map of the same things keeps. */
export interface Arranged {
  columns: Columns;
  /** Of those without a line. */
  rows: RowsToKeep;
}

/** Begins at 0 with its boxes and lines. */
interface PlacedThings extends Size, Arranged {
  /** In the order of the things. */
  boxes: ShapedBox[];
  /** In the order of the links. */
  lines: BoxLine[];
}

export interface InColumns<Layout> {
  layout: Layout;
  columns: Columns;
}

export interface ClosedMap extends InColumns<GroupLayout>, Arranged {}

function boxLinksOf<Thing>(
  withLine: readonly Thing[],
  links: readonly LinkBetween<Thing>[],
): BoxLink[] {
  return links.map((link) => {
    const [first, second] = [withLine.indexOf(link.first), withLine.indexOf(link.second)];

    if (first < 0 || first >= second) {
      throw new Error('A link is not between a group of the map and a later one');
    }

    return {
      first,
      second,
      toSecond: link.toSecond.length,
      toFirst: link.toFirst.length,
    };
  });
}

/** Those with a line in columns, and the others below them or beside them. */
export function placeThings<Thing>(
  { things, links }: LinkedThings<Thing>,
  sizesOf: (thing: Thing) => readonly Size[],
  options: Pick<PlacingOptions, 'gaps'> & Partial<Arranged> = {},
): PlacedThings {
  const linked = new Set(links.flatMap(({ first, second }) => [first, second]));
  const withLine = things.filter((thing) => linked.has(thing));
  const withoutLine = things.filter((thing) => !linked.has(thing));
  const ends = boxLinksOf(withLine, links);
  const placed = withRoomForWords(
    placeLinkedBoxes(withLine.map(sizesOf), ends, options),
    ends,
    links,
  );
  const sizes = withoutLine.map(sizesOf);
  const inRows =
    options.rows === undefined
      ? placeWithoutLine(sizes, placed, options.gaps)
      : placeInRows(sizes, placed, { ...options.rows, gaps: options.gaps });
  const boxes = [...placed.boxes, ...inRows];
  const inThatOrder = [...withLine, ...withoutLine];
  const { x: left, y: top, ...size } = areaOf({ boxes, lines: placed.lines });
  const fromCorner = <Place extends Point>(at: Place): Place => ({
    ...at,
    x: at.x - left,
    y: at.y - top,
  });

  return {
    columns: placed.columns,
    rows: options.rows ?? rowsToKeep(inRows, placed),
    boxes: things.map((thing) => fromCorner(ofBox(boxes, inThatOrder.indexOf(thing)))),
    lines: placed.lines.map((line) => ({ ...line, points: line.points.map(fromCorner) })),
    ...size,
  };
}

/** The map of these boxes, which are in the order of the groups. */
export function layoutOfGroups(
  { width, height, lines }: PlacedThings,
  links: readonly GroupLink[],
  groups: readonly PlacedGroup[],
): GroupLayout {
  return {
    groups,
    lines: lines.map((line, i) => ({ ...line, link: ofBox(links, i) })),
    width,
    height,
  };
}

function place(
  { groups, links, nameOf }: GroupsToPlace,
  mode: CardMode,
  kept: Partial<Arranged>,
): ClosedMap {
  const placed = placeThings(
    { things: groups, links },
    (group) => boxSizes(group, nameOf, mode),
    kept,
  );

  const placedGroup = (group: FileGroup, index: number): PlacedGroup => {
    const { shape, ...box } = ofBox(placed.boxes, index);
    const { columns: ofFiles } = ofBox(boxSizes(group, nameOf, mode), shape);
    const places = filePlaces(group, { width: box.width, columns: ofFiles }, mode);

    return {
      group,
      ...box,
      files: places.map((at, i) => {
        const file = ofBox(group.files, i);

        return {
          file,
          name: nameOf(file.path),
          ...at,
          squares: placeSquaresInFile(file, at, mode),
        };
      }),
    };
  };

  return {
    columns: placed.columns,
    rows: placed.rows,
    layout: layoutOfGroups(placed, links, groups.map(placedGroup)),
  };
}

/**
 * Works out each of the two when it is first asked for, and keeps it. What has a line stands in the
 * same columns with both kinds of cards.
 */
export function forBothCards<Placed extends Pick<Arranged, 'columns'>>(
  placeWith: (mode: CardMode, kept: Partial<Arranged>) => Placed,
): (mode: CardMode) => Placed {
  const compact = once(() => placeWith(CardMode.compact, {}));
  const detailed = once(() => placeWith(CardMode.detailed, { columns: compact().columns }));

  return (mode) => (mode === CardMode.compact ? compact() : detailed());
}

export function namesIn(groups: readonly FileGroup[]): FileNameOf {
  return fileNames(groups.flatMap(({ files }) => files.map(({ path }) => path)));
}

/** The boxes without a line stand wherever each of the two maps fits larger, unless that is given. */
export function closedMaps(
  toPlace: GroupsToPlace,
  keptOf?: (mode: CardMode) => Arranged,
): (mode: CardMode) => ClosedMap {
  return forBothCards((mode, kept) => place(toPlace, mode, keptOf?.(mode) ?? kept));
}

export function groupLayouts({ groups, links }: GroupedBoxes): (mode: CardMode) => GroupLayout {
  const maps = once(() => closedMaps({ groups, links, nameOf: namesIn(groups) }));

  return (mode) => maps()(mode).layout;
}
