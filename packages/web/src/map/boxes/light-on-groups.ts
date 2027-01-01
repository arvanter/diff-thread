import type { FileGroup, GroupFile } from '../../model/file-groups.js';
import { LinkWay } from '../../model/link-way.js';
import type { Box } from '../layout.js';
import type { FileSpot } from '../map-state.js';
import { FrameKind } from '../pick/frame.js';
import type { LineOfLight, Picked } from '../pick/light-times.js';
import { LineColor } from '../pick/light-values.js';
import { boxToShow, movedInto } from '../view.js';
import { LineState, drawnWidth } from './box-line.js';
import {
  isOpened,
  findSquare,
  type FileLine,
  type GroupLayout,
  type GroupLine,
  type PlacedGroup,
} from './group-layout.js';
import { shapeOf, type DrawnLine } from './line-shape.js';
import type { LineOnMap, PickOnGroups } from './pick-on-groups.js';

/** A picked line has no pick at an end, so its way counts from its start. */
function wayFromStart({
  isStartUsed,
  isEndUsed,
}: Pick<DrawnLine, 'isStartUsed' | 'isEndUsed'>): LinkWay {
  if (isStartUsed && isEndUsed) {
    return LinkWay.both;
  }

  return isStartUsed ? LinkWay.in : LinkWay.out;
}

/** What the lines of the map, or of one opened box, stand between. */
interface Ground {
  placeOf: ReadonlyMap<FileGroup | GroupFile, Box>;
  /** The box or the file at which a line of the pick ends. */
  atPick: FileGroup | GroupFile | undefined;
}

/** None for a line that is only lit further on, or not at all. */
function lineOfLight(
  line: GroupLine | FileLine,
  { look, strength: _strength, ...links }: LineOnMap,
  { placeOf, atPick }: Ground,
): LineOfLight[] {
  const [first, second] = [placeOf.get(line.link.first), placeOf.get(line.link.second)];

  if (
    (look?.state !== LineState.lit && look?.state !== LineState.picked) ||
    first === undefined ||
    second === undefined
  ) {
    return [];
  }

  const { points } = line;
  const width = drawnWidth(links.width, look);
  const isPickAtEnd = line.link.second === atPick;
  const [near, far] = isPickAtEnd ? [second, first] : [first, second];

  return [
    {
      points,
      path: shapeOf({ ...links, points, width }).line,
      width,
      ...(look.state === LineState.lit
        ? { color: look.way, way: look.way }
        : { color: LineColor.path, way: wayFromStart(links) }),
      isPickAtEnd,
      ends: {
        atPick: { place: near, kind: FrameKind.box },
        far: { place: far, kind: FrameKind.box },
      },
    },
  ];
}

/** They end at the frames of the files, whose cards can be seen. */
function linesInBox(box: PlacedGroup, { looksOf, spot }: PickOnGroups): LineOfLight[] {
  const { group, files, lines = [] } = box;
  const { lookOfLine } = looksOf(group);
  const ground = {
    placeOf: new Map(files.map((placed) => [placed.file, movedInto(box, placed)])),
    atPick: spot?.file,
  };

  return lines
    .flatMap((line) => lineOfLight(line, lookOfLine(line), ground))
    .map((line) => ({
      ...line,
      points: line.points.map(({ x, y }) => ({ x: box.x + x, y: box.y + y })),
      inBox: group,
    }));
}

function findSquareOnMap(layout: GroupLayout, spot: FileSpot | undefined): Box | undefined {
  if (spot === undefined || !('card' in spot)) {
    return undefined;
  }

  const box = layout.groups.find(({ group }) => group === spot.group);
  const file = box?.files.find((placed) => placed.file === spot.file);
  const square = file && findSquare(file, spot.card);

  return box && file && square && movedInto(box, movedInto(file, square));
}

/** An opened file has the corners of a box, and a closed one those of a card. */
function thingAt(layout: GroupLayout, spot: FileSpot | undefined): Picked['thing'] {
  const place = spot && boxToShow(layout, spot);

  if (spot?.file === undefined) {
    return place && { frame: { place, kind: FrameKind.box }, isInBox: false };
  }

  const square = findSquareOnMap(layout, spot);

  if (square !== undefined) {
    return { frame: { place: square, kind: FrameKind.square }, isInBox: true };
  }

  const isOpenedFile = !('card' in spot) && isOpened(layout, spot.group);

  return (
    place && {
      frame: { place, kind: isOpenedFile ? FrameKind.box : FrameKind.card },
      isInBox: true,
    }
  );
}

/** What the light passes over, from what the map shows of the pick; undefined where that has no place. */
export function lightOnGroups(layout: GroupLayout, pick: PickOnGroups): Picked | undefined {
  const { groups } = layout;
  const ground = {
    placeOf: new Map(groups.map((placed) => [placed.group, placed])),
    atPick: pick.spot?.group,
  };
  const thing = thingAt(layout, pick.spot);
  const lines = [
    ...layout.lines.flatMap((line) => lineOfLight(line, pick.lookOfLine(line), ground)),
    ...groups.flatMap((box) => linesInBox(box, pick)),
  ];

  if (thing === undefined) {
    return lines.length === 0 ? undefined : { lines };
  }

  return { thing, lines };
}
