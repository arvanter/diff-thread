import { compareCodePoints } from '../util/index.js';

export interface Link {
  from: string;
  to: string;
}

export interface Circle extends Link {
  path: string[];
}

export interface CircleSearch {
  links: readonly Link[];
  shown: readonly string[];
  compareKeys: (left: string, right: string) => number;
}

type Targets = ReadonlyMap<string, readonly string[]>;

type CameFrom = ReadonlyMap<string, string | undefined>;

interface Walk {
  reached: readonly string[];
  cameFrom: CameFrom;
}

function targetsOf({ links, compareKeys }: CircleSearch): Targets {
  const targets = new Map<string, Set<string>>();

  for (const { from, to } of links) {
    if (from !== to) {
      targets.set(from, (targets.get(from) ?? new Set()).add(to));
    }
  }

  const inOrder = (left: string, right: string): number =>
    compareKeys(left, right) || compareCodePoints(left, right);

  return new Map([...targets].map(([from, found]) => [from, [...found].sort(inOrder)]));
}

function walkFrom(start: string, targets: Targets, shownBefore: ReadonlySet<string>): Walk {
  const cameFrom = new Map<string, string | undefined>([[start, undefined]]);
  const reached = [start];

  for (const key of reached) {
    for (const target of targets.get(key) ?? []) {
      if (!cameFrom.has(target) && !shownBefore.has(target)) {
        cameFrom.set(target, key);
        reached.push(target);
      }
    }
  }

  return { reached, cameFrom };
}

function pathTo(end: string, cameFrom: CameFrom): string[] {
  const path: string[] = [];

  for (let key: string | undefined = end; key !== undefined; key = cameFrom.get(key)) {
    path.push(key);
  }

  return path.reverse();
}

function circlesClosingAt(
  start: string,
  targets: Targets,
  shownBefore: ReadonlySet<string>,
): Circle[] {
  const { reached, cameFrom } = walkFrom(start, targets, shownBefore);

  return reached
    .filter((key) => targets.get(key)?.includes(start) === true)
    .map((key) => ({ from: key, to: start, path: [...pathTo(key, cameFrom), start] }));
}

export function findCircles(search: CircleSearch): Circle[] {
  const targets = targetsOf(search);
  const shownBefore = new Set<string>();
  const circles: Circle[] = [];

  for (const start of search.shown) {
    if (!shownBefore.has(start)) {
      circles.push(...circlesClosingAt(start, targets, shownBefore));
      shownBefore.add(start);
    }
  }

  return circles;
}
