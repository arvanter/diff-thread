import type { Walkthrough } from '@diffthread/core/types';
import type { LinkedCards } from '../../src/model/card-links.js';
import { codeLinks } from '../../src/model/code-links.js';
import { connectionsOf, type Connection } from '../../src/model/connections.js';
import type { PlacedCode } from '../../src/model/placed-code.js';
import { reviewOf } from '../../src/model/review.js';
import { linksBetween } from './linked.js';
import { fullStep, modified, packageOf, story, symbolAt } from './review-package.js';

export interface CardsAndLinks {
  codes: PlacedCode[];
  links: LinkedCards[];
}

export interface MadeUpChange extends CardsAndLinks {
  connections: Connection[];
}

/** `pay/send` is `send` in `src/pay.ts`. */
export function codeAt(name: string): ReturnType<typeof symbolAt> {
  const [file = '', code = ''] = name.split('/');

  return symbolAt(`src/${file}.ts`, code);
}

export const linked = linksBetween(codeAt);

export function changeOf(parts: Partial<Walkthrough>): MadeUpChange {
  const reviewPackage = packageOf(parts);
  const { cards, linkedCards, stories } = reviewOf(reviewPackage);

  return {
    codes: cards,
    links: linkedCards,
    connections: connectionsOf(codeLinks(reviewPackage.walkthrough, stories)),
  };
}

/** Cards for code like `pay/send`, in reading order. Links to other names go to code without a card. */
export function madeUpChange(cards: readonly string[], ...links: string[]): MadeUpChange {
  const [first = 'none/none', ...rest] = cards;

  return changeOf({
    stories: [
      story(modified(codeAt(first)), ...rest.map((name) => fullStep(modified(codeAt(name)), 1))),
    ],
    edgeUses: linked(...links),
  });
}
