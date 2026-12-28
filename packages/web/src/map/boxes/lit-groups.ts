import type { LinkedCards } from '../../model/card-links.js';
import { codeKey } from '../../model/code-refs.js';
import { uniqueBy } from '../../model/collections.js';
import { connectionKey } from '../../model/connections.js';
import type { FileGroup, GroupFile, GroupOrFile } from '../../model/file-groups.js';
import type { LinkEnd } from '../../model/followed-code.js';
import type { LineLinks } from '../../model/group-links.js';
import { LinkWay } from '../../model/link-way.js';
import { endsOf, endsMeant, linkedCode, type PickedLinks } from '../../model/paths.js';
import type { PlacedCode } from '../../model/placed-code.js';
import {
  joinedWay,
  litLinks,
  reachedTogether,
  type LitLink,
  type LitLinkOf,
  type Reach,
  type Reached,
  type ReachedTogether,
} from '../../model/reach.js';

/** What a line between two boxes, or two files of one, shows of its links that take part, the direct ones alone if there are any. */
export interface ReachedLine extends Omit<LitLink, 'steps'> {
  /** For how wide it is. */
  links: number;
  isFirstUsed: boolean;
  isSecondUsed: boolean;
  /** How many pieces at the other end use the pick; none for a line further on. */
  users?: number;
  /** How many pieces at the other end the pick uses; none for a line further on. */
  used?: number;
}

/** None for what has no part in it, and for the box and the file where the pick is. */
export interface LitGroups {
  ofBox: (group: FileGroup) => ReachedTogether | undefined;
  ofFile: (file: GroupFile) => ReachedTogether | undefined;
  /** Also for the cards of that file; none for the pick itself. */
  ofCard: (card: PlacedCode) => Reached | undefined;
  ofLine: (line: LineLinks) => ReachedLine | undefined;
  /** To the nearest of its links that take part: 1 when one of them is the pick's own. */
  stepsTo: (line: LineLinks) => number | undefined;
}

export interface PickedEnds {
  /** Whether a box, a file or a card holds the code at an end of a link that is meant. */
  isEnd: (place: Pick<FileGroup | GroupFile, 'cards'>) => boolean;
  /** Whether one of its links is meant. */
  isPicked: (line: LineLinks) => boolean;
}

type LitLinkOfLine = LitLink & { link: LinkedCards };

function litLinksOf({ toFirst, toSecond }: LineLinks, litLinkOf: LitLinkOf): LitLinkOfLine[] {
  return [...toFirst, ...toSecond].flatMap((link) => {
    const lit = litLinkOf(link);

    return lit === undefined ? [] : [{ link, ...lit }];
  });
}

function reachedLine(line: LineLinks, litLinkOf: LitLinkOf): ReachedLine | undefined {
  const isToFirst = new Set(line.toFirst);
  const all = litLinksOf(line, litLinkOf);
  const direct = all.filter(({ isFurther }) => !isFurther);
  const isFurther = direct.length === 0;
  const shown = isFurther ? all : direct;
  const way = joinedWay(shown.map((one) => one.way));

  const piecesAt = (end: LinkEnd, ofWay: LinkWay): number =>
    uniqueBy(
      direct.filter((one) => one.way === ofWay),
      ({ link }) => codeKey(link[end].node.code),
    ).length;

  return way === undefined
    ? undefined
    : {
        way,
        isFurther,
        links: shown.length,
        isFirstUsed: shown.some(({ link }) => isToFirst.has(link)),
        isSecondUsed: shown.some(({ link }) => !isToFirst.has(link)),
        ...(isFurther
          ? {}
          : { users: piecesAt('from', LinkWay.in), used: piecesAt('to', LinkWay.out) }),
      };
}

/** Code without a card is in no box, so its spot is `undefined`. */
export function litGroups(reach: Reach, spot: GroupOrFile | undefined): LitGroups {
  const litLinkOf = litLinks(reach);
  const reachedOf = new Map(reach.reached.map((one) => [codeKey(one.card.node.code), one]));
  const togetherIn = (cards: readonly PlacedCode[]): ReachedTogether | undefined =>
    reachedTogether(cards.flatMap(({ node }) => reachedOf.get(codeKey(node.code)) ?? []));

  return {
    ofBox: (group) => (group === spot?.group ? undefined : togetherIn(group.cards)),
    ofFile: (file) => (file === spot?.file ? undefined : togetherIn(file.cards)),
    ofCard: ({ node }) => reachedOf.get(codeKey(node.code)),
    ofLine: (line) => reachedLine(line, litLinkOf),
    stepsTo: (line) => {
      const steps = litLinksOf(line, litLinkOf).map((one) => one.steps);

      return steps.length === 0 ? undefined : Math.min(...steps);
    },
  };
}

export function pickedEnds(picked: PickedLinks): PickedEnds {
  const ends = new Set(linkedCode(picked).map(codeKey));
  const meant = new Set(endsMeant(picked).map(connectionKey));

  return {
    isEnd: ({ cards }) => cards.some(({ node }) => ends.has(codeKey(node.code))),
    isPicked: ({ toFirst, toSecond }) =>
      [...toFirst, ...toSecond].some((link) => meant.has(connectionKey(endsOf(link)))),
  };
}
