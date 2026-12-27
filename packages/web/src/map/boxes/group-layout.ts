import type { FileGroup, GroupFile } from '../../model/file-groups.js';
import type { GroupLink } from '../../model/group-links.js';
import type { GroupedFiles } from '../../model/review.js';
import { CardMode, type Size } from '../card-text.js';
import type { Box } from '../layout.js';
import type { BoxLink } from './arrangement-cost.js';
import type { BoxLine } from './box-lines.js';
import { boxSizes, filePlaces, type SizeInColumns } from './box-sizes.js';
import { placeWithoutLine } from './boxes-without-line.js';
import type { Columns } from './columns.js';
import { fileNames, type FileNameOf } from './file-names.js';
import { ofBox, type Point } from './lane-grid.js';
import { placeLinkedBoxes } from './linked-boxes.js';
import { areaOf } from './map-area.js';

/** Counts from the corner of its box. */
export interface PlacedFile extends Readonly<Box> {
  readonly file: GroupFile;
  readonly name: string;
}

export interface PlacedGroup extends Readonly<Box> {
  readonly group: FileGroup;
  readonly files: readonly PlacedFile[];
}

/** Runs from the first group of the link to the second. */
export interface GroupLine extends Readonly<Omit<BoxLine, 'points'>> {
  readonly points: readonly Readonly<Point>[];
  readonly link: GroupLink;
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
  withLine: FileGroup[];
  withoutLine: FileGroup[];
}

interface Placed {
  layout: GroupLayout;
  columns: Columns;
}

function groupsToPlace({ groups, links }: GroupedBoxes): GroupsToPlace {
  const linked = new Set(links.flatMap(({ first, second }) => [first, second]));

  return {
    groups,
    links,
    nameOf: fileNames(groups.flatMap(({ files }) => files.map(({ path }) => path))),
    withLine: groups.filter((group) => linked.has(group)),
    withoutLine: groups.filter((group) => !linked.has(group)),
  };
}

function boxLinksOf({ links, withLine }: GroupsToPlace): BoxLink[] {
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

function place(toPlace: GroupsToPlace, mode: CardMode, columns?: Columns): Placed {
  const { groups, links, nameOf, withLine, withoutLine } = toPlace;
  const sizesOf = (group: FileGroup): SizeInColumns[] => boxSizes(group, nameOf, mode);
  const linked = placeLinkedBoxes(
    withLine.map(sizesOf),
    boxLinksOf(toPlace),
    columns === undefined ? {} : { columns },
  );
  const boxes = [...linked.boxes, ...placeWithoutLine(withoutLine.map(sizesOf), linked)];
  const inThatOrder = [...withLine, ...withoutLine];
  const { x: left, y: top, ...size } = areaOf({ boxes, lines: linked.lines });
  const fromCorner = <Place extends Point>(at: Place): Place => ({
    ...at,
    x: at.x - left,
    y: at.y - top,
  });

  const placed = (group: FileGroup): PlacedGroup => {
    const { shape, ...box } = ofBox(boxes, inThatOrder.indexOf(group));
    const { columns: ofFiles } = ofBox(sizesOf(group), shape);
    const places = filePlaces(group, { width: box.width, columns: ofFiles }, mode);

    return {
      group,
      ...fromCorner(box),
      files: places.map((at, i) => {
        const file = ofBox(group.files, i);

        return { file, name: nameOf(file.path), ...at };
      }),
    };
  };

  return {
    columns: linked.columns,
    layout: {
      groups: groups.map(placed),
      lines: linked.lines.map((line, i) => ({
        ...line,
        link: ofBox(links, i),
        points: line.points.map(fromCorner),
      })),
      ...size,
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
 * Works out each of the two maps when it is first asked for, and keeps it. The boxes with a
 * line stand in the same columns on both; those without one stand wherever each map fits larger.
 */
export function groupLayouts(grouped: GroupedBoxes): (mode: CardMode) => GroupLayout {
  const toPlace = once(() => groupsToPlace(grouped));
  const compact = once(() => place(toPlace(), CardMode.compact));
  const detailed = once(() => place(toPlace(), CardMode.detailed, compact().columns));

  return (mode) => (mode === CardMode.compact ? compact() : detailed()).layout;
}
