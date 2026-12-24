import type { CardNotes } from './card-notes.js';
import { codeKey, isUnchanged, type CodeRef } from './code-refs.js';
import { lookupBy, uniqueBy } from './collections.js';
import { connectionKey, type Connection } from './connections.js';
import { otherEnd, type IsFollowed, type LinkEnd } from './followed-code.js';
import type { ReviewStory } from './stories.js';
import type { StoryTree } from './story-tree.js';

export const PickedKind = {
  story: 'story',
  code: 'code',
  link: 'link',
  circle: 'circle',
  /** The links from one folder to another. */
  folders: 'folders',
} as const;

export type PickedKind = (typeof PickedKind)[keyof typeof PickedKind];

export type Picked =
  | { kind: typeof PickedKind.story; story: ReviewStory }
  | { kind: typeof PickedKind.code; code: CodeRef }
  | { kind: typeof PickedKind.link; from: CodeRef; to: CodeRef }
  | { kind: typeof PickedKind.circle; circle: readonly CodeRef[] }
  | {
      kind: typeof PickedKind.folders;
      from: string;
      to: string;
      /** The ends at which the files directly in the folder are meant, and not those further in. */
      filesOnlyAt?: readonly LinkEnd[];
      links: readonly Connection[];
    };

export interface CodePath {
  /** Each once. */
  codes: CodeRef[];
  /** In the order of the Walkthrough. */
  links: Connection[];
  /** The code on it that uses something the analysis couldn't follow. */
  withGap: CodeRef[];
  /** The code from where it may go on, because not all that is linked to that code was loaded. */
  withStop: CodeRef[];
}

export type PathOf = (picked: Picked) => CodePath;

interface Walk {
  /** The code it went on from, each once. */
  passed: CodeRef[];
  links: Connection[];
}

/** Goes along the links to that end of them, as far as they lead. */
type WalkTo = (end: LinkEnd, starts: readonly CodeRef[], isLast?: IsLast) => Walk;

type IsLast = (code: CodeRef) => boolean;

const NO_WALK: Walk = { passed: [], links: [] };

function walksAlong(links: readonly Connection[]): WalkTo {
  const linksAt = {
    from: lookupBy(links, ({ from }) => codeKey(from)),
    to: lookupBy(links, ({ to }) => codeKey(to)),
  };

  return (end, starts, isLast = () => false) => {
    const linksOn = linksAt[otherEnd(end)];
    const passed = uniqueBy(starts, codeKey);
    const seen = new Set(passed.map(codeKey));
    const found: Connection[] = [];

    for (const code of passed) {
      for (const link of linksOn(codeKey(code))) {
        const next = link[end];

        found.push(link);

        if (!seen.has(codeKey(next)) && !isLast(next)) {
          seen.add(codeKey(next));
          passed.push(next);
        }
      }
    }

    return { passed, links: found };
  };
}

function isWhereAWayEnds(code: CodeRef): boolean {
  return !isUnchanged(code);
}

/** Without the ways that end in unchanged code. */
function linksToChanges(end: LinkEnd, { links }: Walk): Connection[] {
  const ends = links.map((link) => link[end]).filter(isWhereAWayEnds);

  return walksAlong(links)(otherEnd(end), ends).links;
}

export interface PathSources {
  connections: readonly Connection[];
  trees: readonly StoryTree[];
  notesOf: (code: CodeRef) => CardNotes;
  isFollowed: IsFollowed;
}

interface Walks {
  up?: Walk;
  down?: Walk;
}

type MakePath = (codes: readonly CodeRef[], own: readonly Connection[], walks?: Walks) => CodePath;

function pathMaker(
  links: readonly Connection[],
  { notesOf, isFollowed }: Pick<PathSources, 'notesOf' | 'isFollowed'>,
): MakePath {
  const stopsIn = ({ passed }: Walk, end: LinkEnd): CodeRef[] =>
    passed.filter((code) => notesOf(code).stop !== undefined || !isFollowed(code, end));

  return (codes, own, { up = NO_WALK, down = NO_WALK } = {}) => {
    const isOnIt = new Set([...own, ...linksToChanges('from', up), ...linksToChanges('to', down)]);
    const onIt = links.filter((link) => isOnIt.has(link));
    const stops = [
      ...stopsIn(up, 'from'),
      ...stopsIn(down, 'to').filter(({ piece }) => piece === undefined),
    ];

    return {
      codes: uniqueBy([...codes, ...onIt.flatMap(({ from, to }) => [from, to])], codeKey),
      links: onIt,
      withGap: down.passed.filter((code) => notesOf(code).gaps.length > 0),
      withStop: uniqueBy(stops, codeKey),
    };
  };
}

function cardsOf(story: ReviewStory, trees: readonly StoryTree[]): CodeRef[] {
  return trees
    .filter((tree) => tree.story === story)
    .flatMap(({ nodes }) => nodes.map(({ code }) => code));
}

export function codePaths({ connections, trees, ...sources }: PathSources): PathOf {
  const links = connections.filter(({ from, to }) => codeKey(from) !== codeKey(to));
  const linkOf = lookupBy(links, connectionKey);
  const walkTo = walksAlong(links);
  const pathOf = pathMaker(links, sources);

  const pathOfLink = (from: CodeRef, to: CodeRef): CodePath =>
    pathOf([from, to], linkOf(connectionKey({ from, to })), {
      up: walkTo('from', [from].filter(isUnchanged), isWhereAWayEnds),
      down: walkTo('to', [to].filter(isUnchanged), isWhereAWayEnds),
    });

  const pathOfCircle = (circle: readonly CodeRef[]): CodePath =>
    pathOf(
      circle,
      circle.flatMap((to, index) => {
        const from = circle[index - 1];

        return from === undefined ? [] : linkOf(connectionKey({ from, to }));
      }),
    );

  return (picked) => {
    switch (picked.kind) {
      case PickedKind.story: {
        const codes = cardsOf(picked.story, trees);

        return pathOf(codes, [], { down: walkTo('to', codes) });
      }

      case PickedKind.code: {
        const codes = [picked.code];

        return pathOf(codes, [], { up: walkTo('from', codes), down: walkTo('to', codes) });
      }

      case PickedKind.link:
        return pathOfLink(picked.from, picked.to);
      case PickedKind.circle:
        return pathOfCircle(picked.circle);
      case PickedKind.folders:
        return pathOf([], picked.links);
    }
  };
}
