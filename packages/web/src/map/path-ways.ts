import { codeKey, type CodeRef } from '../model/code-refs.js';
import { lookupBy, uniqueBy } from '../model/collections.js';
import type { Connection } from '../model/connections.js';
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

type LinksFrom = (key: ReturnType<typeof codeKey>) => readonly Connection[];

/** The code with a stop that a link leads to through code without one. */
function reachedPast(link: Connection, linksFrom: LinksFrom, stopsOf: StopsOf): CodeRef[] {
  const passed = [link.to];
  const seen = new Set(passed.map(codeKey));
  const reached: CodeRef[] = [];

  for (const code of passed) {
    for (const { to } of linksFrom(codeKey(code))) {
      if (stopsOf(to).length > 0) {
        reached.push(to);
      } else if (!seen.has(codeKey(to))) {
        seen.add(codeKey(to));
        passed.push(to);
      }
    }
  }

  return uniqueBy(reached, codeKey);
}

export function waysThrough(links: readonly Connection[], stopsOf: StopsOf): Way[] {
  const linksFrom = lookupBy(links, ({ from }) => codeKey(from));
  const newLinksFrom = lookupBy(links, ({ from, isOldUse }) =>
    isOldUse ? undefined : codeKey(from),
  );

  const waysPast = (link: Connection): Way[] => {
    const inNewCode = new Set(
      link.isOldUse ? [] : reachedPast(link, newLinksFrom, stopsOf).map(codeKey),
    );

    return reachedPast(link, linksFrom, stopsOf).flatMap((code) => {
      const isOldUse = !inNewCode.has(codeKey(code));
      const ends = between(stopsOf(link.from), stopsOf(code));

      return ends.map((pair) => ({ ...pair, kind: PathLineKind.through, isOldUse }));
    });
  };

  return links
    .filter(({ from, to }) => stopsOf(from).length > 0 && stopsOf(to).length === 0)
    .flatMap(waysPast);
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
