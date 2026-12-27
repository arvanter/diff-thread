import { LinkWay } from '../../model/link-way.js';
import type { FileSpot } from '../map-state.js';
import { FrameKind, type Frame } from '../pick/frame.js';
import type { LineOfLight, Picked } from '../pick/light-times.js';
import { LineColor } from '../pick/light-values.js';
import { LineState, drawnWidth } from './box-line.js';
import type { GroupLayout, GroupLine, PlacedGroup } from './group-layout.js';
import { shapeOf } from './line-shape.js';
import type { PickOnGroups } from './pick-on-groups.js';

type Ends = Record<'first' | 'second', PlacedGroup>;

function frameOf(place: PlacedGroup): Frame {
  return { place, kind: FrameKind.box };
}

function wayFromPick(isPickUsed: boolean, isFarUsed: boolean): LinkWay {
  if (isPickUsed && isFarUsed) {
    return LinkWay.both;
  }

  return isPickUsed ? LinkWay.in : LinkWay.out;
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
  const { isStartUsed, isEndUsed } = links;
  const width = drawnWidth(links.width, look);
  const isPickAtEnd = second.group === spot?.group;
  const [atPick, far] = isPickAtEnd ? [second, first] : [first, second];

  return {
    points,
    path: shapeOf({ ...links, points, width }).line,
    width,
    color: look.state === LineState.lit ? look.way : LineColor.path,
    way: isPickAtEnd ? wayFromPick(isEndUsed, isStartUsed) : wayFromPick(isStartUsed, isEndUsed),
    isPickAtEnd,
    ends: { atPick: frameOf(atPick), far: frameOf(far) },
  };
}

function thingAt({ groups }: GroupLayout, spot: FileSpot | undefined): Picked['thing'] {
  const box = groups.find(({ group }) => group === spot?.group);

  if (box === undefined || spot?.file === undefined) {
    return box && { frame: frameOf(box), isInBox: false };
  }

  const file = box.files.find((each) => each.file === spot.file);

  return (
    file && {
      frame: {
        place: { ...file, x: box.x + file.x, y: box.y + file.y },
        kind: FrameKind.card,
      },
      isInBox: true,
    }
  );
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
