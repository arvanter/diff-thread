import {
  FrontierReason,
  MechanicalReason,
  SymbolKind,
  type FrontierEntry,
  type Story,
  type SymbolChange,
  type Walkthrough,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { cardLinks } from '../../src/model/card-links.js';
import { codeLinks } from '../../src/model/code-links.js';
import type { CodeRef } from '../../src/model/code-refs.js';
import { connectionsOf } from '../../src/model/connections.js';
import { fileGroups } from '../../src/model/file-groups.js';
import { pickCounts, type PickCount, type PickCounts } from '../../src/model/pick-counts.js';
import { codeReach } from '../../src/model/reach.js';
import { reviewOf } from '../../src/model/review.js';
import { linksBetween } from '../helpers/linked.js';
import { mapByFolderChange } from '../helpers/map-by-folder-change.js';
import {
  fullStep,
  missing,
  modified,
  packageOf,
  story,
  symbolAt,
  unchanged,
} from '../helpers/review-package.js';

const nameAt = (name: string): ReturnType<typeof symbolAt> => symbolAt(`src/${name}.ts`, name);

const linked = linksBetween(nameAt);

const stoppedAt = (
  name: string,
  stop: Pick<FrontierEntry, 'reasons' | 'hiddenCallers'> = {
    reasons: [FrontierReason.callerCap],
    hiddenCallers: 3,
  },
): Partial<Walkthrough> => ({
  context: { symbols: [], edges: [], frontier: [{ symbol: nameAt(name), line: 1, ...stop }] },
});

const isNamed =
  (name: string) =>
  ({ symbol }: CodeRef): boolean =>
    symbol.qualifiedName === name;

function storyOf(changeAt: (name: string) => SymbolChange): Story {
  return story(
    changeAt('user'),
    ...['one', 'two', 'used', 'far'].map((name) => fullStep(changeAt(name), 1)),
  );
}

const looseAt = (loose: string): Partial<Walkthrough> => ({
  stories: [
    storyOf((name) => ({
      ...modified(nameAt(name)),
      ...(name === loose ? { kind: SymbolKind.module } : {}),
    })),
  ],
});

/** Of a change in `user`, `one`, `two`, `used` and `far`; other names have no card. */
function countsOf(
  picked: readonly string[],
  links: readonly string[],
  { edgeUses = [], ...parts }: Partial<Walkthrough> = {},
): PickCounts {
  const reviewPackage = packageOf({
    stories: [storyOf((name) => modified(nameAt(name)))],
    ...parts,
    edgeUses: [...linked(...links), ...edgeUses],
  });
  const { cards, stories, reachOf, details } = reviewOf(reviewPackage);
  const codes = [
    ...cards.map(({ node }) => node.code),
    ...connectionsOf(codeLinks(reviewPackage.walkthrough, stories)).flatMap(({ from, to }) => [
      from,
      to,
    ]),
  ];

  return pickCounts(
    reachOf(picked.flatMap((name) => codes.find(isNamed(name)) ?? [])),
    details.notesOn,
  );
}

type Case = [what: string, links: string[], parts: Partial<Walkthrough>, expected: string[]];

const textOf = ({ pieces, isAtLeast }: PickCount): string =>
  `${isAtLeast ? 'at least ' : ''}${String(pieces)}`;

const textsOf = ({ usedBy, uses, furtherOn }: PickCounts): string[] =>
  [usedBy, uses, furtherOn].map(textOf);

const MAY_BE_MORE: Case[] = [
  [
    'a user of the pick that it uses through others has a use that couldn’t be followed',
    ['user > one', 'one > used', 'used > user'],
    { edgeUses: [missing(nameAt('user'), 'above()')] },
    ['1', '1', 'at least 0'],
  ],
  [
    'loading stopped at used code that uses the pick through others',
    ['user > one', 'one > used', 'used > user'],
    stoppedAt('used'),
    ['1', '1', 'at least 0'],
  ],
  [
    'loading stopped at the pick, and not only for its users',
    ['user > one', 'one > used'],
    stoppedAt('one', { reasons: [FrontierReason.totalCap] }),
    ['at least 1', 'at least 1', 'at least 0'],
  ],
  [
    'loading stopped at what the pick uses, and not only for users',
    ['one > used'],
    stoppedAt('used', { reasons: [FrontierReason.totalCap] }),
    ['0', '1', 'at least 0'],
  ],
  [
    'the pick is loose top-level code',
    ['user > one'],
    looseAt('one'),
    ['at least 1', '0', 'at least 0'],
  ],
  [
    'a user of the pick is loose top-level code',
    ['user > one'],
    looseAt('user'),
    ['1', '0', 'at least 0'],
  ],
  [
    'loading stopped at the pick',
    ['user > one'],
    stoppedAt('one'),
    ['at least 1', '0', 'at least 0'],
  ],
  [
    'the pick uses something that couldn’t be followed',
    ['one > used'],
    { edgeUses: [missing(nameAt('one'), 'here()')] },
    ['0', 'at least 1', 'at least 0'],
  ],
  [
    'code without a card uses the pick, and no card uses that',
    ['none > one'],
    {},
    ['at least 0', '0', 'at least 0'],
  ],
  [
    'code without a card uses the pick, beside a direct link',
    ['none > one', 'user > none', 'user > one'],
    {},
    ['at least 1', '0', 'at least 0'],
  ],
  ['the pick uses code without a card', ['one > none'], {}, ['0', 'at least 0', 'at least 0']],
  [
    'loading stopped at a user of the pick',
    ['user > one'],
    stoppedAt('user'),
    ['1', '0', 'at least 0'],
  ],
  [
    'something that the pick uses has a use that couldn’t be followed',
    ['one > used'],
    { edgeUses: [missing(nameAt('used'), 'below()')] },
    ['0', '1', 'at least 0'],
  ],
  ['code without a card uses a user', ['user > one', 'none > user'], {}, ['1', '0', 'at least 0']],
  [
    'code without a card is used further on',
    ['one > used', 'used > none'],
    {},
    ['0', '1', 'at least 0'],
  ],
];

const EXACT: Case[] = [
  ['what the pick uses is loose top-level code', ['one > used'], looseAt('used'), ['0', '1', '0']],
  [
    'a user of the pick uses something that couldn’t be followed',
    ['user > one'],
    { edgeUses: [missing(nameAt('user'), 'above()')] },
    ['1', '0', '0'],
  ],
  ['loading stopped at what the pick uses', ['one > used'], stoppedAt('used'), ['0', '1', '0']],
  [
    'a user of the pick uses code without a card',
    ['user > one', 'user > none'],
    {},
    ['1', '0', '0'],
  ],
  [
    'code without a card uses what the pick uses',
    ['one > used', 'none > used'],
    {},
    ['0', '1', '0'],
  ],
  [
    'loading stopped at code that has no part in it',
    ['far > two'],
    stoppedAt('two'),
    ['0', '0', '0'],
  ],
];

describe('the numbers of a pick', () => {
  it('are its users, what it uses and what is further on, and say so when nothing is missing', () => {
    const links = ['user > one', 'far > user', 'one > used', 'one > two', 'two > used'];

    expect(countsOf(['one'], links)).toEqual({
      usedBy: { pieces: 1, isAtLeast: false, hasCodeWithoutCard: false },
      uses: { pieces: 2, isAtLeast: false, hasCodeWithoutCard: false },
      furtherOn: { pieces: 1, isAtLeast: false },
    });
  });

  it('count a piece in both that uses the pick and is used by it', () => {
    expect(textsOf(countsOf(['one'], ['two > one', 'one > two', 'user > one']))).toEqual([
      '2',
      '1',
      '0',
    ]);
  });

  it.each(MAY_BE_MORE)('are at least that when %s', (...[, links, parts, expected]) => {
    expect(textsOf(countsOf(['one'], links, parts))).toEqual(expected);
  });

  it.each(EXACT)('are exact when only %s', (...[, links, parts, expected]) => {
    expect(textsOf(countsOf(['one'], links, parts))).toEqual(expected);
  });

  it('may all be too small for code without a card, unchanged or not known better', () => {
    const links = ['user > still', 'still > used'];
    const context = { symbols: [unchanged(nameAt('still'), 3)], edges: [], frontier: [] };

    expect(textsOf(countsOf(['still'], links, { context }))).toEqual([
      'at least 1',
      'at least 1',
      'at least 0',
    ]);
    expect(textsOf(countsOf(['still'], links))).toEqual(['at least 1', 'at least 1', 'at least 0']);
  });

  it('may all be too small for unchanged code with a card, and further on beside it', () => {
    const links = ['one > still', 'still > used'];
    const parts = {
      stories: [
        story(modified(nameAt('one')), {
          ...fullStep(modified(nameAt('used')), 1),
          via: [nameAt('still')],
        }),
      ],
      context: { symbols: [unchanged(nameAt('still'), 3)], edges: [], frontier: [] },
    };

    expect(textsOf(countsOf(['still'], links, parts))).toEqual([
      'at least 1',
      'at least 1',
      'at least 0',
    ]);
    expect(textsOf(countsOf(['one'], links, parts))).toEqual(['0', '1', 'at least 1']);
    expect(textsOf(countsOf(['used'], links, parts))).toEqual(['1', '0', 'at least 1']);
  });

  it('may all be too small for code of a file that is set aside', () => {
    const mechanicalChanges = [
      {
        reason: MechanicalReason.generated,
        repoId: nameAt('still').repoId,
        filePath: 'src/still.ts',
        hunks: [],
      },
    ] satisfies Walkthrough['mechanicalChanges'];

    expect(textsOf(countsOf(['still'], ['user > still'], { mechanicalChanges }))).toEqual([
      'at least 1',
      'at least 0',
      'at least 0',
    ]);
  });

  it('may be too small further on when unchanged code is linked, on both sides', () => {
    const context = { symbols: [unchanged(nameAt('still'), 3)], edges: [], frontier: [] };

    expect(textsOf(countsOf(['used'], ['one > still', 'still > used'], { context }))[2]).toMatch(
      /^at least/,
    );
    expect(textsOf(countsOf(['one'], ['one > still', 'still > used'], { context }))[2]).toMatch(
      /^at least/,
    );
  });

  it('may be too small when only one of several picked pieces has a reason for it', () => {
    const links = ['user > one', 'two > used'];

    expect(textsOf(countsOf(['one', 'two'], links))).toEqual(['1', '1', '0']);
    expect(textsOf(countsOf(['one', 'two'], links, stoppedAt('two')))).toEqual([
      'at least 1',
      '1',
      'at least 0',
    ]);
    expect(
      textsOf(countsOf(['one', 'two'], links, { edgeUses: [missing(nameAt('two'), 'here()')] })),
    ).toEqual(['1', 'at least 1', 'at least 0']);
  });
});

describe('the numbers in the change that brought the map by folder', () => {
  const { codes, connections } = mapByFolderChange();
  const reachOf = codeReach(codes, connections);
  const countsFor = (picked: typeof codes): PickCounts =>
    pickCounts(reachOf(picked.map(({ node }) => node.code)), () => ({ gaps: [] }));

  it('are no users for `reviewOf`, but one without a card', () => {
    const { usedBy } = countsFor(codes.filter(({ node }) => isNamed('reviewOf')(node.code)));

    expect(usedBy).toEqual({ pieces: 0, isAtLeast: true, hasCodeWithoutCard: true });
  });

  it('are at least 38, 19 and 106 for the box `Folder`', () => {
    const box = fileGroups(codes, cardLinks(codes, connections)).find(
      ({ namedAfter }) => namedAfter !== undefined && isNamed('Folder')(namedAfter.node.code),
    );

    expect(textsOf(countsFor(box?.cards ?? []))).toEqual([
      'at least 38',
      'at least 19',
      'at least 106',
    ]);
  });
});
