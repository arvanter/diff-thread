import { LinkWay } from '../../model/link-way.js';
import type { FileSpot } from '../map-state.js';
import { FrameKind, type Frame } from '../pick/frame.js';
import type { LineOfLight, Picked } from '../pick/light-times.js';
import { LineColor } from '../pick/light-values.js';
import { LineState, drawnWidth } from './box-line.js';
import type { GroupLayout, GroupLine, PlacedGroup } from './group-layout.js';
import { shapeOf, type DrawnLine } from './line-shape.js';
import type { PickOnGroups } from './pick-on-groups.js';
import { boxToShow } from '../view.js';

type Ends = Record<'first' | 'second', PlacedGroup>;

function frameOf(place: PlacedGroup): Frame {
  return { place, kind: FrameKind.box };
}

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

/** None for a line that is only lit further on, or not at all. */
function lineOfLight(
  line: GroupLine,
  { lookOfLine, spot }: PickOnGroups,
  { first, second }: Ends,
): LineOfLight | undefined {
  const { look, strength: _strength, ...links } = lookOfLine(line);

  if (look?.state !== LineState.lit && look?.state !== LineState.picked) {
    return undefined;
  }

  const { points } = line;
  const width = drawnWidth(links.width, look);
  const isPickAtEnd = second.group === spot?.group;
  const [atPick, far] = isPickAtEnd ? [second, first] : [first, second];

  return {
    points,
    path: shapeOf({ ...links, points, width }).line,
    width,
    ...(look.state === LineState.lit
      ? { color: look.way, way: look.way }
      : { color: LineColor.path, way: wayFromStart(links) }),
    isPickAtEnd,
    ends: { atPick: frameOf(atPick), far: frameOf(far) },
  };
}

function thingAt(layout: GroupLayout, spot: FileSpot | undefined): Picked['thing'] {
  const place = spot && boxToShow(layout, spot);
  const isInBox = spot?.file !== undefined;

  return place && { frame: { place, kind: isInBox ? FrameKind.card : FrameKind.box }, isInBox };
}

/** What the light passes over, from what the map shows of the pick; undefined where that has no place. */
export function lightOnGroups(layout: GroupLayout, pick: PickOnGroups): Picked | undefined {
  const placeOf = new Map(layout.groups.map((placed) => [placed.group, placed]));
  const thing = thingAt(layout, pick.spot);
  const lines = layout.lines.flatMap((line) => {
    const [first, second] = [placeOf.get(line.link.first), placeOf.get(line.link.second)];

    return first && second ? (lineOfLight(line, pick, { first, second }) ?? []) : [];
  });

  if (thing === undefined) {
    return lines.length === 0 ? undefined : { lines };
  }

  return { thing, lines };
}
