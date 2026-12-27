import { symbolIdToKey } from '@diffthread/core/types';
import type { LinkedCards } from './card-links.js';
import { codeKey, isRemoved, type CodeRef } from './code-refs.js';
import { compareTexts, lookupBy, uniqueBy } from './collections.js';
import type { Connection } from './connections.js';
import { LinkWay } from './link-way.js';
import type { PlacedCode } from './placed-code.js';

export interface Reached {
  /** Of its direct links alone, when it has one. */
  way: LinkWay;
  /** From card to card: 1 for a direct link, also through code without a card. */
  steps: number;
}

export interface ReachedCard extends Reached {
  card: PlacedCode;
  /** To the pick, which it uses, itself or through others; also when `way` tells only the other way. */
  stepsIn?: number;
  /** From the pick, which uses it, itself or through others; also when `way` tells only the other way. */
  stepsOut?: number;
}

/** Code without a card, which the map can't show. */
export interface PassedCode {
  code: CodeRef;
  /** The code next to it, on the side of the pick. */
  before: CodeRef;
  way: typeof LinkWay.in | typeof LinkWay.out;
}

export interface Reach {
  /** Each once, in reading order; code without a card comes last, by its name. */
  picked: CodeRef[];
  /** In reading order, without what is picked. */
  reached: ReachedCard[];
  /** Each once for each code next to it: by way, and then both in the order of `picked`. */
  passed: PassedCode[];
}

/** From users only to their users, and from what is used only to what that uses. */
export type ReachOf = (picked: readonly CodeRef[]) => Reach;

export function isDirect({ steps }: Pick<Reached, 'steps'>): boolean {
  return steps === 1;
}

/** Both ways as soon as two of them differ. */
export function joinedWay(ways: readonly LinkWay[]): LinkWay | undefined {
  const [way, ...others] = uniqueBy(ways, (one) => one);

  return others.length === 0 ? way : LinkWay.both;
}

type Key = ReturnType<typeof codeKey>;

type HasCard = (code: CodeRef) => boolean;

interface Walk {
  steps: Map<Key, number>;
  passed: Pick<PassedCode, 'code' | 'before'>[];
}

type NextTo = (code: CodeRef) => CodeRef[];

function walkFrom(picked: readonly CodeRef[], nextTo: NextTo, hasCard: HasCard): Walk {
  const start = new Set(picked.map(codeKey));
  const seen = new Set<Key>();
  const steps: Walk['steps'] = new Map();
  const passed: Walk['passed'] = [];

  const cardsAfter = (codes: readonly CodeRef[]): CodeRef[] => {
    const onTheWay = [...codes];
    const cards: CodeRef[] = [];

    for (const before of onTheWay) {
      for (const code of nextTo(before).filter((one) => !start.has(codeKey(one)))) {
        if (!hasCard(code)) {
          passed.push({ code, before });
        }

        if (!seen.has(codeKey(code))) {
          seen.add(codeKey(code));
          (hasCard(code) ? cards : onTheWay).push(code);
        }
      }
    }

    return cards;
  };

  let codes = cardsAfter(picked);

  for (let step = 1; codes.length > 0; step += 1) {
    for (const code of codes) {
      steps.set(codeKey(code), step);
    }

    codes = cardsAfter(codes);
  }

  return { steps, passed };
}

function reachedCard(card: PlacedCode, stepsIn?: number, stepsOut?: number): ReachedCard[] {
  const steps = Math.min(stepsIn ?? Infinity, stepsOut ?? Infinity);
  const isShown = (own: number | undefined): boolean =>
    own !== undefined && (own === steps || !isDirect({ steps }));
  const way = joinedWay([
    ...(isShown(stepsIn) ? [LinkWay.in] : []),
    ...(isShown(stepsOut) ? [LinkWay.out] : []),
  ]);

  return way === undefined
    ? []
    : [
        {
          card,
          way,
          steps,
          ...(stepsIn === undefined ? {} : { stepsIn }),
          ...(stepsOut === undefined ? {} : { stepsOut }),
        },
      ];
}

export function codeReach(
  cards: readonly PlacedCode[],
  connections: readonly Connection[],
): ReachOf {
  const cardOf = new Map(cards.map((card) => [codeKey(card.node.code), card]));
  const hasCard = (code: CodeRef): boolean => cardOf.has(codeKey(code));
  const usesOf = lookupBy(connections, ({ from }) => codeKey(from));
  const usersOf = lookupBy(connections, ({ to }) => codeKey(to));

  const inOrder = [...cards].sort((left, right) => left.order - right.order);
  const orderOf = (code: CodeRef): number => cardOf.get(codeKey(code))?.order ?? cards.length;
  const compareCodes = (left: CodeRef, right: CodeRef): number =>
    orderOf(left) - orderOf(right) ||
    compareTexts(symbolIdToKey(left.symbol), symbolIdToKey(right.symbol)) ||
    Number(isRemoved(left)) - Number(isRemoved(right));

  return (codes) => {
    const picked = uniqueBy(codes, codeKey).sort(compareCodes);
    const users = walkFrom(
      picked,
      (code) => usersOf(codeKey(code)).map(({ from }) => from),
      hasCard,
    );
    const used = walkFrom(picked, (code) => usesOf(codeKey(code)).map(({ to }) => to), hasCard);

    return {
      picked,
      reached: inOrder.flatMap((card) => {
        const key = codeKey(card.node.code);

        return reachedCard(card, users.steps.get(key), used.steps.get(key));
      }),
      passed: [
        ...users.passed.map((one) => ({ ...one, way: LinkWay.in })),
        ...used.passed.map((one) => ({ ...one, way: LinkWay.out })),
      ].sort(
        (left, right) =>
          compareTexts(left.way, right.way) ||
          compareCodes(left.before, right.before) ||
          compareCodes(left.code, right.code),
      ),
    };
  };
}

export interface ReachedTogether extends Reached {
  /** How many of the pieces are linked only through others. */
  furtherOn: number;
}

/** What several pieces show as one, such as those of a file: what is direct wins. */
export function reachedTogether(pieces: readonly Reached[]): ReachedTogether | undefined {
  const direct = pieces.filter(isDirect);
  const shown = direct.length > 0 ? direct : pieces;
  const way = joinedWay(shown.map((piece) => piece.way));
  const steps = shown.reduce((least, piece) => Math.min(least, piece.steps), Infinity);

  return way === undefined ? undefined : { way, steps, furtherOn: pieces.length - direct.length };
}

export interface LitLink {
  way: LinkWay;
  /** Whether neither of its two ends is picked. */
  isFurther: boolean;
  /** 1 for a link of the pick itself, and one more for each card between. */
  steps: number;
}

/** None for a link without a part in it, between two picked pieces, or through a picked one without a card. */
export type LitLinkOf = (link: LinkedCards) => LitLink | undefined;

export function litLinks({ picked, reached }: Reach): LitLinkOf {
  const isPicked = new Set(picked.map(codeKey));

  const stepsFrom = (stepsOf: (card: ReachedCard) => number | undefined): Map<Key, number> =>
    new Map([
      ...picked.map((code): [Key, number] => [codeKey(code), 0]),
      ...reached.flatMap((one): [Key, number][] => {
        const steps = stepsOf(one);

        return steps === undefined ? [] : [[codeKey(one.card.node.code), steps]];
      }),
    ]);

  const stepsIn = stepsFrom((one) => one.stepsIn);
  const stepsOut = stepsFrom((one) => one.stepsOut);

  return (link) => {
    const [from, to] = [codeKey(link.from.node.code), codeKey(link.to.node.code)];
    const inTo = isPicked.has(from) ? undefined : stepsIn.get(to);
    const outFrom = isPicked.has(to) ? undefined : stepsOut.get(from);
    const way = joinedWay([
      ...(inTo === undefined ? [] : [LinkWay.in]),
      ...(outFrom === undefined ? [] : [LinkWay.out]),
    ]);
    const steps = 1 + Math.min(inTo ?? Infinity, outFrom ?? Infinity);

    return way === undefined ? undefined : { way, isFurther: !isDirect({ steps }), steps };
  };
}
