import { ChangeKind } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { cardLinks, userCounts, type LinkedCards } from '../../src/model/card-links.js';
import { pickCounts } from '../../src/model/pick-counts.js';
import { reviewOf } from '../../src/model/review.js';
import { aroundAPick } from '../helpers/around-a-pick.js';
import { changeOf, codeAt, linked, madeUpChange } from '../helpers/made-up-change.js';
import { mapByFolderChange } from '../helpers/map-by-folder-change.js';
import { added, fullStep, modified, removed, story, unchanged } from '../helpers/review-package.js';

const CARDS = ['one/a', 'one/b', 'two/c'];

/** `a > c` in the new code, `a - c` only in the old, with `...` behind it through code without a card. */
const textOf = ({ from, to, isOldUse, isThrough }: LinkedCards): string =>
  [
    from.node.code.symbol.qualifiedName,
    isOldUse ? '-' : '>',
    to.node.code.symbol.qualifiedName,
    ...(isThrough ? ['...'] : []),
  ].join(' ');

const linksIn = (...links: string[]): string[] => madeUpChange(CARDS, ...links).links.map(textOf);

const inEitherOrder = (...links: string[]): string[][] => [
  linksIn(...links),
  linksIn(...[...links].reverse()),
];

const sameInEitherOrder = (...texts: string[]): string[][] => [texts, texts];

describe('the links between two cards', () => {
  it('are in the order of the cards that use, and then of those that are used', () => {
    expect(
      inEitherOrder('two/c > one/b', 'one/a > two/c', 'two/c > one/a', 'one/a > one/b'),
    ).toEqual(sameInEitherOrder('a > b', 'a > c', 'c > a', 'c > b'));
  });

  it('are two for code that uses each other', () => {
    expect(linksIn('one/a > two/c', 'two/c - one/a')).toEqual(['a > c', 'c - a']);
  });

  it('can run through code without a card', () => {
    expect(linksIn('one/a > none/x', 'none/x > none/y', 'none/y > two/c')).toEqual(['a > c ...']);
  });

  it('are none from a card to itself, also none through other code and back', () => {
    expect(linksIn('one/a > one/a', 'one/a > none/x', 'none/x > one/a')).toEqual([]);
  });

  it('are none for code without a card', () => {
    expect(linksIn('none/x > none/y', 'none/y > one/a', 'one/a > none/z')).toEqual([]);
  });

  it('tell a card for removed code from the one for its name added again', () => {
    const { links } = changeOf({
      stories: [
        story(
          modified(codeAt('one/a')),
          fullStep(removed(codeAt('two/c')), 1),
          fullStep(added(codeAt('two/c')), 1),
        ),
      ],
      edgeUses: linked('one/a > two/c', 'one/a - two/c'),
    });

    expect(links.map(({ to, isOldUse }) => [to.node.code.piece?.change.change, isOldUse])).toEqual([
      [ChangeKind.removed, true],
      [ChangeKind.added, false],
    ]);
  });
});

describe('a link between two cards', () => {
  it('is an old one when each way there is one of the old code', () => {
    expect(
      inEitherOrder('one/a - two/c', 'one/a > none/x', 'none/x - two/c', 'one/a - none/y'),
    ).toEqual(sameInEitherOrder('a - c'));
  });

  it('is no old one when a way through one piece of code is old and through another new', () => {
    expect(
      inEitherOrder('one/a - none/x', 'none/x > two/c', 'one/a > none/y', 'none/y > two/c'),
    ).toEqual(sameInEitherOrder('a > c ...'));
  });

  it('is a direct one, and no old one, when only the way through other code is new', () => {
    expect(inEitherOrder('one/a - two/c', 'one/a > none/x', 'none/x > two/c')).toEqual(
      sameInEitherOrder('a > c'),
    );
  });
});

describe('the link that opens for two cards', () => {
  /** `x` for the link from `a` to `x`. */
  const opensIn = (...links: string[]): string[] =>
    [links, [...links].reverse()].map((inOrder) => {
      const [link, ...others] = madeUpChange(CARDS, ...inOrder).links;

      expect(others).toEqual([]);

      return link?.toOpen.to.symbol.qualifiedName ?? 'none';
    });

  const always = (name: string): string[] => [name, name];

  it('is the direct one, also when it is old and a way through other code is new', () => {
    expect(opensIn('one/a > two/c', 'one/a > aaa/x', 'aaa/x > two/c')).toEqual(always('c'));
    expect(opensIn('one/a - two/c', 'one/a > aaa/x', 'aaa/x > two/c')).toEqual(always('c'));
  });

  it('is the first one of a way that is in the new code, before one of the old', () => {
    expect(opensIn('one/a > aaa/x', 'aaa/x - two/c', 'one/a > bbb/y', 'bbb/y > two/c')).toEqual(
      always('y'),
    );
  });

  it('is of two new ways the one whose next code comes first by its file, and then by its name', () => {
    expect(opensIn('one/a > bbb/x', 'bbb/x > two/c', 'one/a > aaa/y', 'aaa/y > two/c')).toEqual(
      always('y'),
    );
    expect(opensIn('one/a > aaa/y', 'aaa/y > two/c', 'one/a > aaa/x', 'aaa/x > two/c')).toEqual(
      always('x'),
    );
  });

  it('is in one file the one whose next code stands first, by its line and not by its name', () => {
    const opensAt = (lineOfX: number, lineOfY: number): (string | undefined)[] => {
      const edgeUses = linked('one/a > aaa/x', 'aaa/x > two/c', 'one/a > aaa/y', 'aaa/y > two/c');

      return [edgeUses, [...edgeUses].reverse()].map((inOrder) => {
        const { links } = changeOf({
          stories: [story(modified(codeAt('one/a')), fullStep(modified(codeAt('two/c')), 1))],
          edgeUses: inOrder,
          context: {
            symbols: [unchanged(codeAt('aaa/x'), lineOfX), unchanged(codeAt('aaa/y'), lineOfY)],
            edges: [],
            frontier: [],
          },
        });

        return links[0]?.toOpen.to.symbol.qualifiedName;
      });
    };

    expect(opensAt(20, 3)).toEqual(always('y'));
    expect(opensAt(3, 20)).toEqual(always('x'));
  });
});

describe('how many other cards use a card', () => {
  const { cards, linkedCards, reachOf, details } = reviewOf(aroundAPick());
  const usersOf = userCounts(linkedCards);

  it('is the number that a pick of it says', () => {
    const inPicks = cards.map(
      ({ node }) => pickCounts(reachOf([node.code]), details.notesOn).usedBy.pieces,
    );

    expect(cards.map(usersOf)).toEqual(inPicks);
  });

  it('counts links that only the old code had, and those through code without a card', () => {
    const usersIn = (name: string): number[] =>
      cards.filter(({ node }) => node.code.symbol.qualifiedName === name).map(usersOf);

    expect(['o1', 't1', 't2', 'n1'].map(usersIn)).toEqual([[4], [2], [1], [0]]);
  });
});

describe('the links of the change that brought the map by folder', () => {
  const { codes, connections } = mapByFolderChange();
  const links = cardLinks(codes, connections);
  const through = links.filter(({ isThrough }) => isThrough);

  it('are 671 direct ones and 86 through code without a card, 12 of them old', () => {
    expect(links.length - through.length).toBe(671);
    expect(through).toHaveLength(86);
    expect(through.filter(({ isOldUse }) => isOldUse)).toHaveLength(12);
  });

  it('are the same with the cards and the connections turned around', () => {
    expect(cardLinks([...codes].reverse(), [...connections].reverse())).toEqual(links);
  });
});
