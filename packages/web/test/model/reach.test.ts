import { ChangeKind } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { cardLinks } from '../../src/model/card-links.js';
import { codeKey, type CodeRef } from '../../src/model/code-refs.js';
import { fileGroups } from '../../src/model/file-groups.js';
import { LinkWay } from '../../src/model/link-way.js';
import {
  codeReach,
  isDirect,
  litLinks,
  reachedTogether,
  type Reach,
  type Reached,
} from '../../src/model/reach.js';
import {
  changeOf,
  codeAt,
  linked,
  madeUpChange,
  type MadeUpChange,
} from '../helpers/made-up-change.js';
import { mapByFolderChange } from '../helpers/map-by-folder-change.js';
import { added, fullStep, modified, removed, story } from '../helpers/review-package.js';

const nameOf = ({ symbol }: CodeRef): string => symbol.qualifiedName;

/** `user > pick` for links between code in one file; a name that isn't among the cards has none. */
function changeWith(cards: string, ...links: string[]): MadeUpChange {
  const inFile = (text: string): string => text.replace(/\w+/g, 'any/$&');

  return madeUpChange(cards.split(' ').map(inFile), ...links.map(inFile));
}

function reachIn({ codes, connections }: MadeUpChange, ...picked: string[]): Reach {
  const all = [
    ...codes.map(({ node }) => node.code),
    ...connections.flatMap(({ from, to }) => [from, to]),
  ];

  return codeReach(
    codes,
    connections,
  )(picked.flatMap((name) => all.find((code) => nameOf(code) === name) ?? []));
}

const textsOf = ({ reached }: Reach): string[] =>
  reached.map(({ card, way, steps }) => `${nameOf(card.node.code)}: ${way} ${String(steps)}`);

const passedIn = ({ passed }: Reach): string[] =>
  passed.map(({ code, before, way }) => `${way}: ${nameOf(code)} beside ${nameOf(before)}`);

const litIn = (change: MadeUpChange, ...picked: string[]): string[] => {
  const litOf = litLinks(reachIn(change, ...picked));

  return change.links.flatMap((link) => {
    const lit = litOf(link);
    const ends = [link.from, link.to].map(({ node }) => nameOf(node.code)).join(' > ');

    return lit === undefined ? [] : [`${ends}: ${lit.isFurther ? 'further ' : ''}${lit.way}`];
  });
};

describe('what is linked with a pick', () => {
  it('are its users and theirs, and what it uses and what that uses, each with its steps', () => {
    const change = changeWith(
      'pick user far1 used far2',
      'user > pick',
      'far1 > user',
      'pick > used',
      'used > far2',
    );

    expect(textsOf(reachIn(change, 'pick'))).toEqual([
      'user: in 1',
      'far1: in 2',
      'used: out 1',
      'far2: out 2',
    ]);
  });

  it('never turns around: not what a user uses besides, nor who else uses what it uses', () => {
    const change = changeWith(
      'pick user besides used other',
      'user > pick',
      'user > besides',
      'pick > used',
      'other > used',
    );

    expect(textsOf(reachIn(change, 'pick'))).toEqual(['user: in 1', 'used: out 1']);
  });

  it('is direct where it is that too, with the way of its direct links alone', () => {
    const change = changeWith('pick user used', 'user > pick', 'pick > used', 'used > user');

    expect(textsOf(reachIn(change, 'pick'))).toEqual(['user: in 1', 'used: out 1']);
  });

  it('goes both ways where direct links do', () => {
    const change = changeWith('pick other', 'other > pick', 'pick > other');

    expect(textsOf(reachIn(change, 'pick'))).toEqual(['other: both 1']);
  });

  it('goes both ways further on, with the smaller number of steps', () => {
    const change = changeWith(
      'pick user used deep far',
      'user > pick',
      'far > user',
      'pick > used',
      'used > deep',
      'deep > far',
    );

    expect(textsOf(reachIn(change, 'pick'))).toEqual([
      'user: in 1',
      'used: out 1',
      'deep: both 2',
      'far: both 2',
    ]);
  });

  it('ends in a circle, and never has the pick itself', () => {
    const change = changeWith('pick one two', 'pick > one', 'one > two', 'two > pick');

    expect(textsOf(reachIn(change, 'pick'))).toEqual(['one: out 1', 'two: in 1']);
    expect(reachIn(change, 'pick').passed).toEqual([]);
  });

  it('is none for a use of itself, and for code without a link', () => {
    const change = changeWith('pick other', 'pick > pick');

    expect(reachIn(change, 'pick')).toMatchObject({ reached: [], passed: [] });
  });

  it('counts a link of the old code as one', () => {
    expect(textsOf(reachIn(changeWith('pick user', 'user - pick'), 'pick'))).toEqual([
      'user: in 1',
    ]);
  });

  it('is that of all picked pieces together, without the pieces themselves', () => {
    const change = changeWith('one two user used', 'one > two', 'user > one', 'two > used');

    expect(textsOf(reachIn(change, 'one', 'two'))).toEqual(['user: in 1', 'used: out 1']);
  });

  it('is the same in any order of the cards, the links and the picked pieces, also given twice', () => {
    const change = changeWith(
      'one two user used far',
      'user > one',
      'none1 > one',
      'none2 > two',
      'none1 > two',
      'two > used',
      'used > none3',
      'none3 > far',
    );
    const turned = {
      ...change,
      codes: [...change.codes].reverse(),
      connections: [...change.connections].reverse(),
    };

    expect(reachIn(turned, 'two', 'one', 'two')).toEqual(reachIn(change, 'one', 'two'));
    expect(reachIn(change, 'none2', 'one', 'none1')).toEqual(
      reachIn(turned, 'none1', 'none2', 'one'),
    );
  });
});

describe('code without a card', () => {
  it('costs no step on the way, however much there is of it', () => {
    const change = changeWith(
      'pick user far',
      'user > none1',
      'none1 > none2',
      'none2 > pick',
      'far > none3',
      'none3 > user',
    );

    expect(textsOf(reachIn(change, 'pick'))).toEqual(['user: in 1', 'far: in 2']);
  });

  it('is as near as the shortest way to it', () => {
    const change = changeWith(
      'pick near far',
      'pick > near',
      'near > none',
      'none > far',
      'pick > none',
    );

    expect(textsOf(reachIn(change, 'pick'))).toEqual(['near: out 1', 'far: out 1']);
  });

  it('is known with each code beside it, also where it leads nowhere', () => {
    const change = changeWith(
      'pick user deep used',
      'none1 > pick',
      'user > pick',
      'none1 > user',
      'pick > none4',
      'pick > used',
      'used > none2',
      'none2 > none3',
      'used > deep',
      'deep > none5',
    );

    expect(passedIn(reachIn(change, 'pick'))).toEqual([
      'in: none1 beside pick',
      'in: none1 beside user',
      'out: none4 beside pick',
      'out: none5 beside deep',
      'out: none2 beside used',
      'out: none3 beside none2',
    ]);
  });

  it('can be the pick, with the nearest cards on both sides linked directly', () => {
    const change = changeWith(
      'user used far',
      'user > none1',
      'none1 > none2',
      'none2 > used',
      'far > user',
    );

    expect(textsOf(reachIn(change, 'none1'))).toEqual(['user: in 1', 'used: out 1', 'far: in 2']);
    expect(passedIn(reachIn(change, 'none1'))).toEqual(['out: none2 beside none1']);
  });

  it('is not passed when it is what is picked', () => {
    const change = changeWith('one two', 'one > none', 'none > two', 'two > one');

    expect(passedIn(reachIn(change, 'none'))).toEqual([]);
    expect(textsOf(reachIn(change, 'none'))).toEqual(['one: in 1', 'two: out 1']);
  });
});

describe('a link between two cards beside a pick', () => {
  it('comes in or goes out by which of its ends is picked', () => {
    const change = changeWith('pick user used', 'user > pick', 'pick > used');

    expect(litIn(change, 'pick')).toEqual(['pick > used: out', 'user > pick: in']);
  });

  it('is further on between others, by the side of the pick on which they are', () => {
    const change = changeWith(
      'pick user far1 used far2',
      'user > pick',
      'far1 > user',
      'pick > used',
      'used > far2',
    );

    expect(litIn(change, 'pick')).toEqual([
      'pick > used: out',
      'user > pick: in',
      'far1 > user: further in',
      'used > far2: further out',
    ]);
  });

  it('is further on between two users of the pick, and between two that it uses', () => {
    const change = changeWith(
      'pick user1 user2 used1 used2',
      'user1 > pick',
      'user2 > pick',
      'user1 > user2',
      'pick > used1',
      'pick > used2',
      'used1 > used2',
    );

    expect(litIn(change, 'pick').filter((text) => text.includes('further'))).toEqual([
      'user1 > user2: further in',
      'used1 > used2: further out',
    ]);
  });

  it('goes both ways further on in a circle with the pick', () => {
    const change = changeWith(
      'pick one two three',
      'pick > one',
      'one > two',
      'two > three',
      'three > pick',
    );

    expect(litIn(change, 'pick')).toEqual([
      'pick > one: out',
      'one > two: further both',
      'two > three: further both',
      'three > pick: in',
    ]);
  });

  it('is further on also from a user that the pick uses through others, and to such a used one', () => {
    const change = changeWith(
      'pick user used below above',
      'user > pick',
      'pick > used',
      'used > user',
      'user > below',
      'above > used',
    );

    expect(litIn(change, 'pick')).toEqual([
      'pick > used: out',
      'user > pick: in',
      'user > below: further out',
      'used > user: further both',
      'above > used: further in',
    ]);
  });

  it('shows nothing between two picked pieces, and where it has no part', () => {
    const change = changeWith('one two user besides', 'one > two', 'user > one', 'user > besides');

    expect(litIn(change, 'one', 'two')).toEqual(['user > one: in']);
  });

  it('is lit when it runs through code without a card', () => {
    const change = changeWith('pick user', 'user > none', 'none > pick');

    expect(litIn(change, 'pick')).toEqual(['user > pick: in']);
  });
});

describe('how many steps away a link between two cards is', () => {
  const stepsIn = (change: MadeUpChange, ...picked: string[]): string[] => {
    const litOf = litLinks(reachIn(change, ...picked));

    return change.links.map((link) => {
      const ends = [link.from, link.to].map(({ node }) => nameOf(node.code)).join(' > ');

      return `${ends}: ${String(litOf(link)?.steps)}`;
    });
  };

  it('is one more than the end through which it is reached, on both sides', () => {
    const change = changeWith(
      'pick user far1 used far2 far3',
      'user > pick',
      'far1 > user',
      'pick > used',
      'used > far2',
      'far2 > far3',
    );

    expect(stepsIn(change, 'pick')).toEqual([
      'pick > used: 1',
      'user > pick: 1',
      'far1 > user: 2',
      'used > far2: 2',
      'far2 > far3: 3',
    ]);
  });

  it('counts from the end that is used, also when the other one is nearer', () => {
    const change = changeWith(
      'pick user far deep',
      'user > pick',
      'far > user',
      'deep > far',
      'user > deep',
    );

    expect(stepsIn(change, 'pick')).toEqual([
      'user > pick: 1',
      'user > deep: 4',
      'far > user: 2',
      'deep > far: 3',
    ]);
  });

  it('counts on the side on which it is reached, and not to what is direct on the other', () => {
    const change = changeWith(
      'pick user used below',
      'user > pick',
      'pick > used',
      'used > user',
      'user > below',
    );

    expect(stepsIn(change, 'pick')).toEqual([
      'pick > used: 1',
      'user > pick: 1',
      'user > below: 3',
      'used > user: 2',
    ]);
  });

  it('is the smaller one of both sides', () => {
    const change = changeWith(
      'pick one two three',
      'pick > one',
      'one > two',
      'two > three',
      'three > pick',
    );

    expect(stepsIn(change, 'pick')).toEqual([
      'pick > one: 1',
      'one > two: 2',
      'two > three: 2',
      'three > pick: 1',
    ]);
  });

  it('is none without a part in the pick', () => {
    const change = changeWith('one two user besides', 'one > two', 'user > one', 'user > besides');

    expect(stepsIn(change, 'one', 'two')).toEqual([
      'one > two: undefined',
      'user > one: 1',
      'user > besides: undefined',
    ]);
  });
});

describe('two pieces of one name, removed and added again, that both have no card', () => {
  const again = codeAt('any/again');
  const { codes, connections } = changeOf({
    stories: [
      story(modified(codeAt('any/pick')), fullStep(removed(again), 1), fullStep(added(again), 1)),
    ],
    edgeUses: linked('any/pick - any/again', 'any/pick > any/again'),
  });
  const cards = codes.filter(({ node }) => nameOf(node.code) === 'pick');
  const changeIn = ({ piece }: CodeRef): ChangeKind | undefined => piece?.change.change;

  it('come in the same order whichever link is first', () => {
    const passedWith = (links: typeof connections): (ChangeKind | undefined)[] =>
      codeReach(
        cards,
        links,
      )(cards.map(({ node }) => node.code)).passed.map(({ code }) => changeIn(code));

    expect(passedWith(connections)).toEqual([ChangeKind.added, ChangeKind.removed]);
    expect(passedWith([...connections].reverse())).toEqual(passedWith(connections));
  });

  it('come in the same order whichever is picked first', () => {
    const both = codes.map(({ node }) => node.code).filter((code) => nameOf(code) === 'again');
    const pickedWith = (picked: CodeRef[]): (ChangeKind | undefined)[] =>
      codeReach(cards, connections)(picked).picked.map(changeIn);

    expect(pickedWith(both)).toEqual([ChangeKind.added, ChangeKind.removed]);
    expect(pickedWith([...both].reverse())).toEqual(pickedWith(both));
  });
});

describe('several pieces together', () => {
  const [directIn, directOut, farIn, farOut] = [
    { way: 'in', steps: 1 },
    { way: 'out', steps: 1 },
    { way: 'in', steps: 3 },
    { way: 'out', steps: 2 },
  ] as const satisfies Reached[];

  it('show what is direct, and how many are further on', () => {
    expect(reachedTogether([farOut, directIn, farIn])).toEqual({
      way: 'in',
      steps: 1,
      furtherOn: 2,
    });
  });

  it('go both ways when their direct ones do', () => {
    expect(reachedTogether([directIn, directOut])).toEqual({ way: 'both', steps: 1, furtherOn: 0 });
    expect(reachedTogether([directIn, { way: 'both', steps: 1 }])?.way).toBe('both');
  });

  it('show the least number of steps, and the ways of all, where none is direct', () => {
    expect(reachedTogether([farIn, farOut])).toEqual({ way: 'both', steps: 2, furtherOn: 2 });
    expect(reachedTogether([farIn])).toEqual({ way: 'in', steps: 3, furtherOn: 1 });
  });

  it('show nothing when there are none', () => {
    expect(reachedTogether([])).toBeUndefined();
  });
});

describe('the picks of the change that brought the map by folder', () => {
  const { codes, connections } = mapByFolderChange();
  const reachOf = codeReach(codes, connections);
  const links = cardLinks(codes, connections);
  const groups = fileGroups(codes, links);

  const numbersOf = (picked: readonly { node: { code: CodeRef } }[]): string => {
    const { reached } = reachOf(picked.map(({ node }) => node.code));
    const direct = reached.filter(isDirect);
    const withWay = (way: string): number =>
      direct.filter((one) => one.way === way || one.way === 'both').length;

    return `${String(direct.length)} and ${String(reached.length - direct.length)}, in ${String(withWay('in'))}, out ${String(withWay('out'))}`;
  };

  const named = (name: string): typeof codes =>
    codes.filter(({ node }) => nameOf(node.code) === name);

  it('light as many pieces as the design says: a box, a file and two cards', () => {
    const box = groups.find(({ namedAfter }) =>
      namedAfter === undefined ? false : nameOf(namedAfter.node.code) === 'Folder',
    );
    const file = box?.files.find(({ path }) => path.endsWith('/folders.ts'));

    expect(numbersOf(box?.cards ?? [])).toBe('55 and 106, in 38, out 19');
    expect(numbersOf(file?.cards ?? [])).toMatch(/^44 and 96,/);
    expect(numbersOf(named('FolderUse'))).toMatch(/^10 and 141,/);
    expect(numbersOf(named('PageMemory'))).toBe('17 and 36, in 14, out 3');
  });

  it('light in full exactly the cards at the other ends of the lines that they light in full', () => {
    const sorted = (texts: string[]): string[] => [...new Set(texts)].sort();

    const cardsBeside = ({ reached }: Reach): string[] =>
      reached
        .filter(isDirect)
        .flatMap(({ card, way }) =>
          (way === LinkWay.both ? [LinkWay.in, LinkWay.out] : [way]).map(
            (one) => `${one} ${String(card.order)}`,
          ),
        );

    const endsOfLines = (reach: Reach, pick: CodeRef): string[] => {
      const litOf = litLinks(reach);

      return links.flatMap((link) => {
        const { from, to } = link;
        const other = codeKey(from.node.code) === codeKey(pick) ? to : from;

        return litOf(link)?.isFurther === false
          ? [`${other === to ? LinkWay.out : LinkWay.in} ${String(other.order)}`]
          : [];
      });
    };

    const differing = codes.filter(({ node }) => {
      const reach = reachOf([node.code]);

      return sorted(cardsBeside(reach)).join() !== sorted(endsOfLines(reach, node.code)).join();
    });

    expect(differing.map(({ node }) => nameOf(node.code))).toEqual([]);
  });
});
