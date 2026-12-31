import type { LineLinks } from '../../model/group-links.js';
import { TEXT } from '../../ui/values.js';
import { roomForWordsOf } from '../pick/line-words.js';
import type { BoxLink } from './arrangement-cost.js';
import { ofBox, STEP, type Point } from './lane-grid.js';
import type { LinkedBoxes } from './linked-boxes.js';

interface Stretch {
  from: number;
  to: number;
}

const lengthOf = ({ from, to }: Stretch): number => to - from;

const endsOf = ({ first, second }: BoxLink): number[] => [first, second];

function without({ from, to }: Stretch, free: readonly Stretch[]): Stretch[] {
  return free
    .flatMap((each) => [
      { from: each.from, to: Math.min(each.to, from) },
      { from: Math.max(each.from, to), to: each.to },
    ])
    .filter((left) => lengthOf(left) > 0);
}

/** Where none of the others comes as near as two rows of words reach. */
function freeOn([start, end]: readonly [Point, Point], others: readonly Point[][]): Stretch[] {
  const whole = { from: Math.min(start.x, end.x), to: Math.max(start.x, end.x) };

  return others
    .flatMap((points) => points.slice(1).map((to, i) => [points[i] ?? to, to] as const))
    .filter(
      ([from, to]) =>
        Math.min(from.y, to.y) < start.y + TEXT.label.line &&
        Math.max(from.y, to.y) > start.y - TEXT.label.line,
    )
    .map(([from, to]) => ({ from: Math.min(from.x, to.x), to: Math.max(from.x, to.x) }))
    .reduce((free, taken) => without(taken, free), [whole]);
}

function betweenColumns({ columns, boxes }: LinkedBoxes, { first, second }: BoxLink): Stretch {
  const columnOf = (box: number): number => columns.findIndex((column) => column.includes(box));
  const right = Math.max(columnOf(first), columnOf(second));
  const [before, after] = [columns[right - 1] ?? [], columns[right] ?? []];

  return {
    from: Math.max(...before.map((box) => ofBox(boxes, box).x + ofBox(boxes, box).width)),
    to: Math.min(...after.map((box) => ofBox(boxes, box).x)),
  };
}

function movedFrom(place: number, by: number, { columns, boxes, lines }: LinkedBoxes): LinkedBoxes {
  const moved = <Place extends { x: number }>(at: Place): Place =>
    at.x < place ? at : { ...at, x: at.x + by };

  return {
    columns,
    boxes: boxes.map(moved),
    lines: lines.map((line) => ({ ...line, points: line.points.map(moved) })),
  };
}

/**
 * Two columns stand further apart only where a line that runs straight from one to the next has
 * less room than its longest words need. All to the right of that place moves by the same.
 */
export function withRoomForWords(
  placed: LinkedBoxes,
  pairs: readonly BoxLink[],
  links: readonly LineLinks[],
): LinkedBoxes {
  const all = pairs.flatMap((pair, line) => endsOf(pair).map((picked) => ({ line, picked })));

  return all.reduce((before, { line, picked }) => {
    const [start, end, ...more] = ofBox(before.lines, line).points;

    if (start === undefined || end === undefined || more.length > 0 || start.y !== end.y) {
      return before;
    }

    const others = before.lines.filter(
      (_, i) => i !== line && endsOf(ofBox(pairs, i)).includes(picked),
    );
    const between = betweenColumns(before, ofBox(pairs, line));
    const [widest] = freeOn(
      [start, end],
      others.map(({ points }) => points),
    )
      .filter(({ from, to }) => Math.max(from, between.from) < Math.min(to, between.to))
      .sort((one, other) => lengthOf(other) - lengthOf(one) || one.from - other.from);

    if (widest === undefined) {
      return before;
    }

    const missing = roomForWordsOf(ofBox(links, line)) - lengthOf(widest);

    return missing > 0
      ? movedFrom(Math.min(widest.to, between.to), Math.ceil(missing / STEP) * STEP, before)
      : before;
  }, placed);
}
