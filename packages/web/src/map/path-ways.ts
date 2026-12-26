import type { CodeRef } from '../model/code-refs.js';
import { lookupBy, uniqueBy } from '../model/collections.js';
import type { Connection } from '../model/connections.js';
import { linksPast } from '../model/links-past.js';
import type { Box, Curve, Drawing } from './layout.js';

export const PathLineKind = {
  link: 'link',
  /** From a tag to the card it stands for. */
  sameCode: 'same-code',
  /** Through code that has no card. */
  through: 'through',
} as const;

export type PathLineKind = (typeof PathLineKind)[keyof typeof PathLineKind];

export interface PathLine extends Drawing {
  kind: PathLineKind;
  isOldUse: boolean;
  /** The point halfway, for a line through code without a card. */
  middle?: Curve['middle'];
}

/** Where a line can start or end: a card, or a closed box. */
export interface Stop {
  id: string;
  /** Of the story or folder it is in. */
  boxId: string;
  box: Box;
}

export interface Way {
  from: Stop;
  to: Stop;
  kind: PathLineKind;
  isOldUse: boolean;
}

export type StopsOf = (code: CodeRef) => readonly Stop[];

/** Of the stops for two pieces of code, two in one box if there are, or else the first of each. */
export function between(from: readonly Stop[], to: readonly Stop[]): Pick<Way, 'from' | 'to'>[] {
  const pairs = from.flatMap((start) => to.map((end) => ({ from: start, to: end })));
  const pair = pairs.find((found) => found.from.boxId === found.to.boxId) ?? pairs[0];

  return pair === undefined || pair.from.id === pair.to.id ? [] : [pair];
}

export function waysThrough(links: readonly Connection[], stopsOf: StopsOf): Way[] {
  return linksPast(links, (code) => stopsOf(code).length > 0).flatMap(({ from, to, isOldUse }) =>
    between(stopsOf(from), stopsOf(to)).map((ends) => ({
      ...ends,
      kind: PathLineKind.through,
      isOldUse,
    })),
  );
}

type Draw = (from: Box, to: Box) => Curve;

function drawn({ from, to, kind, isOldUse }: Way, draw: Draw): PathLine {
  const { line, head, middle } = draw(from.box, to.box);

  return {
    kind,
    isOldUse,
    line,
    head,
    ...(kind === PathLineKind.through ? { middle } : {}),
  };
}

/** Each two stops once for each kind of line, as an old use when all of them are. */
export function drawnOnce(ways: readonly Way[], draw: Draw): PathLine[] {
  const keyOf = ({ from, to, kind }: Way): string => `${kind} ${from.id} ${to.id}`;
  const waysWith = lookupBy(ways, keyOf);

  return uniqueBy(ways, keyOf).map((way) =>
    drawn({ ...way, isOldUse: waysWith(keyOf(way)).every(({ isOldUse }) => isOldUse) }, draw),
  );
}
