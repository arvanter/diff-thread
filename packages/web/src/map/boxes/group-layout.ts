import type { FileGroup, GroupFile } from '../../model/file-groups.js';
import type { FileLink, GroupLink, LinkBetween } from '../../model/group-links.js';
import type { GroupedFiles } from '../../model/review.js';
import { CardMode, type Size } from '../card-text.js';
import type { Box } from '../layout.js';
import type { BoxLink } from './arrangement-cost.js';
import type { BoxLine } from './box-lines.js';
import { boxSizes, filePlaces } from './box-sizes.js';
import { placeWithoutLine } from './boxes-without-line.js';
import type { Columns } from './columns.js';
import { fileNames, type FileNameOf } from './file-names.js';
import type { PlacedCardInBox } from './file-shapes.js';
import { ofBox, type Point } from './lane-grid.js';
import { placeLinkedBoxes, type PlacingOptions, type ShapedBox } from './linked-boxes.js';
import { areaOf } from './map-area.js';

/** Counts from the corner of its box. */
export interface PlacedFile extends Readonly<Box> {
  readonly file: GroupFile;
  readonly name: string;
  /** Only in an opened box. */
  readonly cards?: readonly PlacedCardInBox[];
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
}

/** Begins at 0 with its boxes and lines. */
export interface GroupLayout extends Readonly<Size> {
  /** In the order of the groups. */
  readonly groups: readonly PlacedGroup[];
  /** In the order of the links. */
  readonly lines: readonly GroupLine[];
}

/** Where a line meets one of its two boxes. */
export function endAt({ points, link }: GroupLine, group: FileGroup): Readonly<Point> {
  return (link.first === group ? points[0] : points.at(-1)) ?? { x: 0, y: 0 };
}

export type GroupedBoxes = Pick<GroupedFiles, 'groups' | 'links'>;

interface GroupsToPlace extends GroupedBoxes {
  nameOf: FileNameOf;
}

interface LinkedThings<Thing> {
  things: readonly Thing[];
  links: readonly LinkBetween<Thing>[];
}

/** Begins at 0 with its boxes and lines. */
interface PlacedThings extends Size {
  columns: Columns;
  /** In the order of the things. */
  boxes: ShapedBox[];
  /** In the order of the links. */
  lines: BoxLine[];
}

export interface InColumns<Layout> {
  layout: Layout;
  columns: Columns;
}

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
  options: Pick<PlacingOptions, 'columns' | 'gaps'> = {},
): PlacedThings {
  const linked = new Set(links.flatMap(({ first, second }) => [first, second]));
  const withLine = things.filter((thing) => linked.has(thing));
  const withoutLine = things.filter((thing) => !linked.has(thing));
  const placed = placeLinkedBoxes(withLine.map(sizesOf), boxLinksOf(withLine, links), options);
  const boxes = [
    ...placed.boxes,
    ...placeWithoutLine(withoutLine.map(sizesOf), placed, options.gaps),
  ];
  const inThatOrder = [...withLine, ...withoutLine];
  const { x: left, y: top, ...size } = areaOf({ boxes, lines: placed.lines });
  const fromCorner = <Place extends Point>(at: Place): Place => ({
    ...at,
    x: at.x - left,
    y: at.y - top,
  });

  return {
    columns: placed.columns,
    boxes: things.map((thing) => fromCorner(ofBox(boxes, inThatOrder.indexOf(thing)))),
    lines: placed.lines.map((line) => ({ ...line, points: line.points.map(fromCorner) })),
    ...size,
  };
}

function place(
  { groups, links, nameOf }: GroupsToPlace,
  mode: CardMode,
  columns?: Columns,
): InColumns<GroupLayout> {
  const { boxes, lines, ...placed } = placeThings(
    { things: groups, links },
    (group) => boxSizes(group, nameOf, mode),
    columns === undefined ? {} : { columns },
  );

  const placedGroup = (group: FileGroup, index: number): PlacedGroup => {
    const { shape, ...box } = ofBox(boxes, index);
    const { columns: ofFiles } = ofBox(boxSizes(group, nameOf, mode), shape);
    const places = filePlaces(group, { width: box.width, columns: ofFiles }, mode);

    return {
      group,
      ...box,
      files: places.map((at, i) => {
        const file = ofBox(group.files, i);

        return { file, name: nameOf(file.path), ...at };
      }),
    };
  };

  return {
    columns: placed.columns,
    layout: {
      groups: groups.map(placedGroup),
      lines: lines.map((line, i) => ({ ...line, link: ofBox(links, i) })),
      width: placed.width,
      height: placed.height,
    },
  };
}

function once<Thing>(make: () => Thing): () => Thing {
  let made: { thing: Thing } | undefined;

  return () => {
    made ??= { thing: make() };

    return made.thing;
  };
}

/**
 * Works out each of the two when it is first asked for, and keeps it. What has a line stands in the
 * same columns with both kinds of cards.
 */
export function forBothCards<Layout>(
  placeWith: (mode: CardMode, columns?: Columns) => InColumns<Layout>,
): (mode: CardMode) => Layout {
  const compact = once(() => placeWith(CardMode.compact));
  const detailed = once(() => placeWith(CardMode.detailed, compact().columns));

  return (mode) => (mode === CardMode.compact ? compact() : detailed()).layout;
}

/** The boxes without a line stand wherever each of the two maps fits larger. */
export function groupLayouts({ groups, links }: GroupedBoxes): (mode: CardMode) => GroupLayout {
  const nameOf = once(() =>
    fileNames(groups.flatMap(({ files }) => files.map(({ path }) => path))),
  );

  return forBothCards((mode, columns) => place({ groups, links, nameOf: nameOf() }, mode, columns));
}
