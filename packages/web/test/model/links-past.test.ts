import { ChangeKind } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { codeLinks } from '../../src/model/code-links.js';
import { connectionsOf } from '../../src/model/connections.js';
import { linksPast } from '../../src/model/links-past.js';
import { storiesOf } from '../../src/model/stories.js';
import { linksBetween } from '../helpers/linked.js';
import {
  added,
  fullStep,
  modified,
  removed,
  story,
  symbolIn,
  walkthroughOf,
} from '../helpers/review-package.js';

const linked = linksBetween(symbolIn);
const WITH_CARD = ['a', 'b', 'c'];

function pastIn(...links: string[]): string[] {
  const connections = connectionsOf(codeLinks(walkthroughOf({ edgeUses: linked(...links) }), []));
  const found = linksPast(connections, ({ symbol }) => WITH_CARD.includes(symbol.qualifiedName));

  return found.map(
    ({ from, to, isOldUse }) =>
      `${from.symbol.qualifiedName} ${isOldUse ? '-' : '>'} ${to.symbol.qualifiedName}`,
  );
}

const inEitherOrder = (...links: string[]): string[][] => [
  pastIn(...links),
  pastIn(...[...links].reverse()),
];

describe('the links through code without a card', () => {
  it('lead from code with a card to the next one with a card, however much is in between', () => {
    expect(pastIn('a > x', 'x > y', 'y > b', 'b > c')).toEqual(['a > b']);
  });

  it('come in the order of the links they start with, and for each the nearest code first', () => {
    expect(pastIn('b > y', 'x > c', 'a > x', 'y > a', 'x > b')).toEqual([
      'b > a',
      'a > c',
      'a > b',
    ]);
    expect(pastIn('a > x', 'x > y', 'y > b', 'x > c')).toEqual(['a > c', 'a > b']);
  });

  it('are given for each link that they start with, also when two reach the same code', () => {
    expect(pastIn('a > x', 'a > y', 'x > b', 'y > b')).toEqual(['a > b', 'a > b']);
  });

  it('are none between two pieces of code with a card, and none to code that leads to no card', () => {
    expect(pastIn('a > b', 'b > c', 'a > x', 'x > y')).toEqual([]);
  });

  it('are none from code without a card', () => {
    expect(pastIn('x > y', 'y > a')).toEqual([]);
  });

  it('end at code that uses itself in a circle, and can lead back to where they start', () => {
    expect(pastIn('a > x', 'x > x', 'x > y', 'y > x', 'y > a')).toEqual(['a > a']);
  });
});

describe('the link that a way through code without a card starts with', () => {
  const startsIn = (...links: string[]): string[] => {
    const connections = connectionsOf(codeLinks(walkthroughOf({ edgeUses: linked(...links) }), []));

    return linksPast(connections, ({ symbol }) => WITH_CARD.includes(symbol.qualifiedName)).map(
      ({ to, start }) => {
        expect(connections).toContain(start);

        return `${to.symbol.qualifiedName} by ${start.from.symbol.qualifiedName} > ${start.to.symbol.qualifiedName}`;
      },
    );
  };

  it('is kept, and not a later one', () => {
    expect(startsIn('a > x', 'x > y', 'y > b')).toEqual(['b by a > x']);
  });

  it('is kept for each way when two lead to the same code, and when one leads to two', () => {
    expect(startsIn('a > x', 'a > y', 'x > b', 'y > b')).toEqual(['b by a > x', 'b by a > y']);
    expect(startsIn('a > x', 'x > b', 'x > c')).toEqual(['b by a > x', 'c by a > x']);
  });
});

describe('a link through code without a card', () => {
  it('is an old one when each way there has a link that only the old code had', () => {
    expect(inEitherOrder('a > x', 'x - b')).toEqual([['a - b'], ['a - b']]);
    expect(inEitherOrder('a > x', 'x - y', 'x > z', 'y > b', 'z - b')).toEqual([
      ['a - b'],
      ['a - b'],
    ]);
  });

  it('is no old one when one of the ways is in the new code, whichever is found first', () => {
    expect(inEitherOrder('a > x', 'x - b', 'x > y', 'y > b')).toEqual([['a > b'], ['a > b']]);
    expect(inEitherOrder('a > x', 'x - y', 'x > z', 'y > b', 'z > b')).toEqual([
      ['a > b'],
      ['a > b'],
    ]);
  });

  it('is an old one when only the old code had the link that it starts with', () => {
    expect(inEitherOrder('a - x', 'x > b')).toEqual([['a - b'], ['a - b']]);
  });

  it('tells the removed one of a name that was removed and added again from the added one', () => {
    const [from, pay] = [symbolIn('a'), symbolIn('pay')];
    const walkthrough = walkthroughOf({
      stories: [story(modified(from), fullStep(added(pay), 1), fullStep(removed(pay), 1))],
      edgeUses: linked('a > x', 'x - pay', 'x > pay'),
    });
    const connections = connectionsOf(codeLinks(walkthrough, storiesOf(walkthrough.stories)));
    const found = linksPast(connections, ({ piece }) => piece !== undefined);

    expect(found.map(({ to, isOldUse }) => [to.piece?.change.change, isOldUse])).toEqual([
      [ChangeKind.removed, true],
      [ChangeKind.added, false],
    ]);
  });

  it('says nothing about the ways that start with another link', () => {
    expect(inEitherOrder('a > x', 'x - b', 'a > y', 'y > b')).toEqual([
      ['a - b', 'a > b'],
      ['a > b', 'a - b'],
    ]);
  });
});
