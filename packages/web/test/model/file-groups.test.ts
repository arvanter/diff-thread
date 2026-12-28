import { FactKind, MechanicalReason } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { cardLinks } from '../../src/model/card-links.js';
import { fileGroups, type FileGroup, type GroupFile } from '../../src/model/file-groups.js';
import { reviewOf } from '../../src/model/review.js';
import { changeInFolders } from '../helpers/change-in-folders.js';
import { changeOf, codeAt, madeUpChange, type CardsAndLinks } from '../helpers/made-up-change.js';
import { mapByFolderChange } from '../helpers/map-by-folder-change.js';
import {
  added,
  fullStep,
  hunkOf,
  modified,
  packageOf,
  removed,
  sharedStep,
  story,
  unchanged,
} from '../helpers/review-package.js';

/** As the design lists them: each group with its number of cards, and then its files with theirs. */
const NINE_GROUPS = [
  [
    'Folder 68',
    'model/folders.ts 22',
    'map/folder-text.ts 20',
    'map/folder-layout.ts 12',
    'map/folder-box.tsx 9',
    'map/box-text.ts 5',
  ],
  [
    'AnyLayout 41',
    'map/view.ts 14',
    'map/folders-on-map.tsx 7',
    'map/both-maps.tsx 4',
    'map/use-map-moves.ts 4',
    'map/path-lines.tsx 4',
    'page-memory.ts 3',
    'map/story-lines.tsx 3',
    'map/stories-on-map.tsx 2',
  ],
  ['PathLineKind 38', 'map/path-on-map.ts 16', 'map/path-ways.ts 12', 'map/path-on-folders.ts 10'],
  [
    'MapState 37',
    'map/map-state.ts 25',
    'map/map-toolbar.tsx 5',
    'map/folder-tools.tsx 5',
    'model/review.ts 2',
  ],
  ['MapLayout 28', 'map/layout.ts 28'],
  [
    'MapByFolder 27',
    'map/story-map.tsx 7',
    'map/drawn-map.ts 6',
    'map/map-view.tsx 4',
    'map/fit-text.ts 3',
    'map/card.tsx 3',
    'code/panel-actions.ts 2',
    'map/card-text.ts 1',
    'map/zoom-tools.tsx 1',
  ],
  [
    'PickedKind 25',
    'map/path-words.ts 9',
    'model/paths.ts 5',
    'map/map-status.tsx 4',
    'model/followed-code.ts 2',
    'map/shown-path.ts 2',
    'code/panel-state.ts 1',
    'code-words.ts 1',
    'code-text.tsx 1',
  ],
  [
    'countWithFact 15',
    'map/story-box.tsx 6',
    'map/box-size.tsx 3',
    'model/map-facts.ts 2',
    'map/box-title.tsx 2',
    'map/name-lines.tsx 2',
  ],
  ['MapLegendProps 14', 'map/map-legend.tsx 14'],
];

type Code = ReturnType<typeof codeAt>;

const nameOf = ({ namedAfter }: FileGroup): string =>
  namedAfter?.node.code.symbol.qualifiedName ?? 'on their own';

const shortOf = ({ path }: GroupFile): string =>
  path.replace(/^(packages\/web\/)?src\//, '').replace(/^(\w+)\.ts$/, '$1');

const listOf = (groups: readonly FileGroup[]): string[][] =>
  groups.map((group) => [
    `${nameOf(group)} ${String(group.cards.length)}`,
    ...group.files.map((file) => `${shortOf(file)} ${String(file.cards.length)}`),
  ]);

const groupsOf = ({ codes, links }: CardsAndLinks): FileGroup[] => fileGroups(codes, links);

/** The name of each group and its files. */
const groupsIn = (cards: readonly string[], ...links: string[]): string[] =>
  groupsOf(madeUpChange(cards, ...links)).map(
    (group) => `${nameOf(group)}: ${group.files.map(shortOf).join(' ')}`,
  );

/** The same items in another order, which is the same each time. */
const mixed = <T>(items: readonly T[]): T[] =>
  items
    .map((item, index) => ({ item, place: (index * 37) % items.length, index }))
    .sort((left, right) => left.place - right.place || left.index - right.index)
    .map(({ item }) => item);

/** The numbers of all cards in the groups and in their files, lowest first, and the files. */
function contentOf(groups: readonly FileGroup[]): {
  inGroups: number[];
  inFiles: number[];
  paths: string[];
} {
  const files = groups.flatMap((group) => group.files);
  const inOrder = (cards: CardsAndLinks['codes']): number[] =>
    cards.map(({ order }) => order).sort((left, right) => left - right);

  return {
    inGroups: inOrder(groups.flatMap(({ cards }) => cards)),
    inFiles: inOrder(files.flatMap(({ cards }) => cards)),
    paths: files.map(({ path }) => path),
  };
}

const turned = <T>(items: readonly T[]): T[] => [...items].reverse();

describe('the groups of the change that brought the map by folder', () => {
  const { codes, connections } = mapByFolderChange();
  const links = cardLinks(codes, connections);
  const groups = fileGroups(codes, links);

  it('are the nine of the design, with their names, files and numbers of cards', () => {
    expect(listOf(groups)).toEqual(NINE_GROUPS);
  });

  it('have each card once, and no file twice', () => {
    const { inGroups, inFiles, paths } = contentOf(groups);

    expect(inGroups).toEqual(codes.map(({ order }) => order));
    expect(inFiles).toEqual(inGroups);
    expect(new Set(paths).size).toBe(43);
    expect(paths).toHaveLength(43);
  });

  it.each([
    { what: 'the cards turned around', given: [turned(codes), links] as const },
    { what: 'the links turned around', given: [codes, turned(links)] as const },
    { what: 'both turned around', given: [turned(codes), turned(links)] as const },
    { what: 'both in a mixed order', given: [mixed(codes), mixed(links)] as const },
  ])('are the same with $what', ({ given }) => {
    expect(fileGroups(...given)).toEqual(groups);
  });

  it('are the same when the links are found among connections in a mixed order', () => {
    expect(fileGroups(codes, cardLinks(mixed(codes), mixed(connections)))).toEqual(groups);
  });
});

describe('the groups of a small change', () => {
  it.each([
    {
      what: 'a card stands for two of the stories',
      change: changeOf(changeInFolders().walkthrough),
      files: 7,
    },
    {
      what: 'the files are read in turn',
      change: madeUpChange(
        ['a/a1', 'b/b1', 'a/a2', 'c/c', 'b/b2', 'd/d'],
        ...['a/a1 > b/b1', 'b/b1 > a/a2', 'b/b1 > b/b2', 'c/c > none/x', 'none/x > a/a1'],
      ),
      files: 4,
    },
  ])('have each card once, and no file twice, where $what', ({ change, files }) => {
    const { inGroups, inFiles, paths } = contentOf(groupsOf(change));

    expect(inGroups).toEqual(change.codes.map(({ order }) => order));
    expect(inFiles).toEqual(inGroups);
    expect(new Set(paths).size).toBe(files);
    expect(paths).toHaveLength(files);
  });
});

describe('the files that go together', () => {
  const CHAIN = ['a/a > b/b', 'b/b > c/c', 'c/c > d/d', 'd/d > e/e'];
  const triangles = ['a/a > b/b', 'b/b > e/e', 'e/e > a/a', 'a/a > c/c', 'c/c > d/d', 'd/d > a/a'];
  const inOrder = (order: string): string[] =>
    groupsIn(
      order.split(' ').map((name) => `${name}/${name}`),
      ...CHAIN,
    ).map((group) => group.replace(/^\w+: /, ''));

  it('are those that use each other more than the rest of the change', () => {
    expect(
      groupsIn(
        ['a/a', 'b/b', 'c/c', 'd/d'],
        'a/a > b/b',
        'b/b > a/a',
        'c/c > d/d',
        'd/d > c/c',
        'a/a > c/c',
      ),
    ).toEqual(['a: a b', 'c: c d']);
  });

  it('are, where two joins gain the same, those of the pair that is read first', () => {
    expect(inOrder('a b c d e')).toEqual(['a b c', 'd e']);
    expect(inOrder('e d c b a')).toEqual(['e d c', 'b a']);
  });

  it('are those of the pair whose other group is read first, where the first one is the same', () => {
    expect(inOrder('c d e a b')).toEqual(['c d e', 'a b']);
    expect(inOrder('c a b d e')).toEqual(['c a b', 'd e']);
  });

  it('are those of the pair whose first group is read first, also when its other one is read last', () => {
    expect(groupsIn(['a/a', 'b/b', 'c/c', 'd/d', 'e/e'], ...triangles)).toEqual([
      'a: a b e',
      'c: c d',
    ]);
  });

  it.each([
    { what: 'a chain', cards: ['c/c', 'a/a', 'b/b', 'd/d', 'e/e'], links: CHAIN },
    { what: 'two triangles', cards: ['a/a', 'b/b', 'c/c', 'd/d', 'e/e'], links: triangles },
  ])('are the same for $what with the cards and the links turned around', ({ cards, links }) => {
    const change = madeUpChange(cards, ...links);

    expect(fileGroups(turned(change.codes), turned(change.links))).toEqual(groupsOf(change));
  });

  it('are not joined where that gains nothing, though it loses nothing either', () => {
    const square = ['a/a > b/b', 'b/b > c/c', 'c/c > d/d', 'd/d > a/a'];

    expect(groupsIn(['a/a', 'b/b', 'c/c', 'd/d'], ...square)).toEqual(['a: a b', 'c: c d']);
  });

  it('go together by the links of the old code too', () => {
    expect(groupsIn(['a/a', 'b/b', 'c/c'], 'a/a - b/b')).toEqual(['a: a b', 'on their own: c']);
  });

  it('are not joined by links through code without a card, and still not on their own', () => {
    expect(
      groupsIn(
        ['a/first', 'a/used', 'a/unused', 'b/b', 'c/c'],
        'a/first > a/used',
        'a/used > a/first',
        'a/used > none/x',
        'none/x > b/b',
      ),
    ).toEqual(['unused: a', 'b: b', 'on their own: c']);
  });

  it('stay alone when a link inside a file weighs more than one to another file', () => {
    const inside = ['a', 'b'].flatMap((file) => [
      `${file}/one > ${file}/two`,
      `${file}/two > ${file}/one`,
    ]);

    expect(
      groupsIn(['a/one', 'a/two', 'b/one', 'b/two'], ...inside, 'a/one > b/one').map(
        (group) => group.split(': ')[1],
      ),
    ).toEqual(['a', 'b']);
  });

  it('are weighed against all links of the change, also those inside a file on its own', () => {
    const inFiles = ['a/a1 > a/a2', 'b/b1 > b/b2', 'x/x1 > x/x2', 'x/x2 > x/x1'];
    const cards = ['a/a1', 'a/a2', 'b/b1', 'b/b2', 'x/x1', 'x/x2'];

    expect(groupsIn(cards, ...inFiles, 'a/a1 > b/b1')).toEqual(['a1: a b', 'on their own: x']);
  });
});

describe('the order', () => {
  it('of groups and of their files is by most cards, and of equal ones by reading order', () => {
    const cards = ['a/a', 'b/b', 'c/c', 'd/d1', 'd/d2', 'e/e', 'f/f'];
    const groups = groupsOf(madeUpChange(cards, 'a/a > b/b', 'c/c > d/d1', 'e/e > f/f'));

    expect(listOf(groups).map(([name = '', ...files]) => [name.split(' ')[1], ...files])).toEqual([
      ['3', 'd 2', 'c 1'],
      ['2', 'a 1', 'b 1'],
      ['2', 'e 1', 'f 1'],
    ]);
  });

  it('of the files in a group is the reading order too, where they were joined in another', () => {
    expect(groupsIn(['a/a', 'b/b', 'c/c'], 'a/a > c/c', 'c/c > a/a', 'a/a > b/b')).toEqual([
      'a: a b c',
    ]);
  });

  it('has the files without a link last, also when they have the most cards', () => {
    expect(
      listOf(groupsOf(madeUpChange(['x/x1', 'a/a', 'x/x2', 'y/y', 'b/b', 'x/x3'], 'a/a > b/b'))),
    ).toEqual([
      ['a 2', 'a 1', 'b 1'],
      ['on their own 4', 'x 3', 'y 1'],
    ]);
  });

  it('of the cards in a group is the reading order, whatever file they are in', () => {
    const [group] = groupsOf(madeUpChange(['a/a1', 'b/b1', 'a/a2', 'b/b2'], 'a/a1 > b/b1'));

    expect(group?.cards.map(({ order }) => order)).toEqual([0, 1, 2, 3]);
  });
});

describe('a group', () => {
  const usedBy = (code: string): string[] => [`a/a > ${code}`, `c/c > ${code}`];
  const named = (cards: readonly string[], ...links: string[]): string[] =>
    groupsOf(madeUpChange(cards, ...links)).map(nameOf);

  it('has the name of the code with the most users, in the group or outside it', () => {
    expect(
      named(
        ['a/a1', 'a/a2', 'b/b1', 'b/b2', 'b/b3'],
        ...['a/a1 > a/a2', 'a/a2 > a/a1'],
        ...['b/b1 > b/b2', 'b/b1 > b/b3', 'b/b2 > b/b3', 'b/b3 > b/b1'],
        'b/b1 > a/a2',
      ),
    ).toEqual(['b3', 'a2']);
  });

  it('has the name of the one that is read first, where two have as many users', () => {
    expect(named(['a/a', 'b/one', 'c/c', 'b/two'], ...usedBy('b/one'), ...usedBy('b/two'))).toEqual(
      ['one'],
    );
    expect(named(['a/a', 'b/two', 'c/c', 'b/one'], ...usedBy('b/one'), ...usedBy('b/two'))).toEqual(
      ['two'],
    );
  });

  it('has the name of the first one that nothing uses, where none has two users', () => {
    expect(named(['b/b', 'a/a', 'c/c'], 'a/a > b/b', 'c/c > b/c')).toEqual(['a', 'on their own']);
  });

  it('has the name of the first one, where each is used once in a circle', () => {
    expect(named(['b/b', 'c/c', 'a/a'], 'a/a > b/b', 'b/b > c/c', 'c/c > a/a')).toEqual(['b']);
  });

  it('counts a use of the old code for its name, and none through code without a card', () => {
    expect(
      named(['a/a', 'b/b', 'a/c'], 'a/a > b/b', 'a/c - b/b', 'b/b > none/x', 'none/x > a/a'),
    ).toEqual(['b']);
    expect(named(['a/a', 'b/b', 'a/c'], 'a/a > b/b', 'a/c > none/x', 'none/x > b/b')).toEqual([
      'a',
    ]);
  });

  it('is none in a change without a card', () => {
    expect(fileGroups([], [])).toEqual([]);
  });
});

describe('a file in a group', () => {
  const stateOf = ({ isRemoved, isUnchanged }: GroupFile): string[] => [
    ...(isRemoved ? ['removed'] : []),
    ...(isUnchanged ? ['unchanged'] : []),
  ];

  it('is a removed or an unchanged one when all its cards are', () => {
    const passed = ['same/one', 'same/two', 'mixed/same', 'made/made'].map(codeAt);
    const [gone, ...rest] = [
      removed(codeAt('gone/one')),
      removed(codeAt('gone/two')),
      removed(codeAt('partly/gone')),
      added(codeAt('partly/new')),
      removed(codeAt('mixed/gone')),
    ].map((change) => fullStep(change, 1));
    const groups = groupsOf(
      changeOf({
        stories: [
          story(modified(codeAt('pay/pay')), ...(gone ? [{ ...gone, via: passed }] : []), ...rest),
        ],
        context: {
          symbols: passed.map((symbol) => unchanged(symbol, 3)),
          edges: [],
          frontier: [],
        },
        mechanicalChanges: [
          {
            repoId: codeAt('made/made').repoId,
            filePath: codeAt('made/made').filePath,
            reason: MechanicalReason.generated,
          },
        ],
      }),
    );
    const files = groups.flatMap((group) => group.files);

    expect(Object.fromEntries(files.map((file) => [shortOf(file), stateOf(file)]))).toEqual({
      pay: [],
      gone: ['removed'],
      partly: [],
      same: ['unchanged'],
      mixed: [],
      made: [],
    });
  });

  it('has its lines and how many of its cards have a warning, each card once', () => {
    const { groupedFiles } = reviewOf(changeInFolders());
    const files = groupedFiles.groups.flatMap((group) => group.files);

    expect(
      files.map(({ path, lines, cardsWithWarning }) => [
        path,
        lines.added,
        lines.removed,
        cardsWithWarning,
      ]),
    ).toEqual([
      ['src/lib/log.ts', 0, 0, 0],
      ['src/money/book.ts', 2, 2, 1],
      ['src/pay/refund.ts', 0, 0, 0],
      ['src/money/tax.ts', 1, 0, 0],
      ['src/pay/form/fields/amount.ts', 0, 0, 0],
      ['src/pay/pay.ts', 3, 1, 0],
      ['src/pay/form/send.ts', 0, 0, 1],
    ]);
  });
});

describe('a file with several cards', () => {
  it('has the lines of all of them, and counts each card with a warning once', () => {
    const [first, second, third, passed, other] = [
      'pay/first',
      'pay/second',
      'pay/third',
      'pay/passed',
      'other/other',
    ].map(codeAt) as [Code, Code, Code, Code, Code];
    const { codes, links } = changeOf({
      stories: [
        story(
          modified(first, hunkOf(first.filePath, 3, 1)),
          { ...fullStep(modified(second, hunkOf(second.filePath, 2, 0)), 1), via: [passed] },
          fullStep(modified(third, hunkOf(third.filePath, 0, 4)), 1),
        ),
        story(modified(other), { ...fullStep(modified(codeAt('other/more')), 1), via: [passed] }),
      ],
      context: { symbols: [unchanged(passed, 3)], edges: [], frontier: [] },
      facts: [
        { kind: FactKind.callersNotUpdated, symbol: first },
        {
          kind: FactKind.circularDependency,
          from: second,
          to: first,
          path: [first, second, first],
        },
        {
          kind: FactKind.circularDependency,
          from: third,
          to: passed,
          path: [passed, third, passed],
        },
      ],
    });
    const [group] = fileGroups(codes, links);

    expect(codes.find(({ ids }) => ids.length === 2)?.filePath).toBe('src/pay.ts');
    expect(
      group?.files.map((file) => [
        shortOf(file),
        file.cards.length,
        file.lines,
        file.cardsWithWarning,
      ]),
    ).toEqual([
      ['pay', 4, { added: 5, removed: 5 }, 2],
      ['other', 2, { added: 0, removed: 0 }, 0],
    ]);
  });

  it('has the path that its code has now, also where only lines of the old file are left', () => {
    const [moved, other] = ['new/moved', 'new/other'].map(codeAt) as [Code, Code];
    const { codes, links } = changeOf({
      stories: [
        story(
          { ...modified(moved, hunkOf(moved.filePath, 0, 2)), oldFilePath: 'src/old.ts' },
          fullStep(modified(other, hunkOf(other.filePath, 1, 0)), 1),
        ),
      ],
    });

    expect(codes[0]?.node.code.place.filePath).toBe('src/old.ts');
    expect(groupsOf({ codes, links }).flatMap(({ files }) => files.map(shortOf))).toEqual(['new']);
  });
});

describe('the groups of a review', () => {
  it('have a place for each card of each story, also for one whose code another story shows', () => {
    const { groupedFiles, trees } = reviewOf(changeInFolders());
    const cards = trees.flatMap(({ nodes }) => nodes);
    const logs = cards.filter(({ code }) => code.symbol.qualifiedName === 'log');

    expect(cards).toHaveLength(8);
    expect(logs.map(({ id }) => id)).toEqual(['1-2', '2-1']);
    expect(groupedFiles.spotOf('2-1')).toBe(groupedFiles.spotOf('1-2'));

    for (const { id, code } of cards) {
      const spot = groupedFiles.spotOf(id);

      expect(spot?.file.path).toBe(code.place.filePath);
      expect(spot?.file.cards.flatMap(({ ids }) => ids)).toContain(id);
      expect(spot?.group.files).toContain(spot?.file);
      expect(groupedFiles.groups).toContain(spot?.group);
    }
  });

  it('have a place of its own for each piece of code, with the one card that the box has for it', () => {
    const { groupedFiles, trees } = reviewOf(changeInFolders());
    const cards = trees.flatMap(({ nodes }) => nodes);
    const spots = new Set(cards.map(({ id }) => groupedFiles.spotOf(id)));

    expect(spots.size).toBe(cards.length - 1);

    for (const { id, code } of cards) {
      const spot = groupedFiles.spotOf(id);

      expect(spot?.card.node.code.symbol).toEqual(code.symbol);
      expect(spot?.card.ids).toContain(id);
      expect(spot?.file.cards).toContain(spot?.card);
    }
  });

  it('have the place of code in a renamed file in the file as it is called now', () => {
    const moved = codeAt('new/moved');
    const { groupedFiles } = reviewOf(
      packageOf({
        stories: [
          story({
            ...modified(moved, hunkOf(moved.filePath, 0, 2)),
            oldFilePath: 'src/old.ts',
          }),
        ],
      }),
    );
    const spot = groupedFiles.spotOf('1-0');

    expect(spot?.file.path).toBe('src/new.ts');
    expect(spot?.card.node.code.symbol).toEqual(moved);
  });

  it('have no place for a tag, only for the card that it stands for', () => {
    const { groupedFiles, trees } = reviewOf(
      packageOf({
        stories: [
          story(modified(codeAt('pay/pay'))),
          story(modified(codeAt('shop/shop')), sharedStep(codeAt('pay/pay'), 0)),
        ],
      }),
    );

    expect(trees.flatMap(({ nodes }) => nodes.map(({ id }) => id))).toEqual(['1-0', '2-0', '2-1']);
    expect(groupedFiles.spotOf('1-0')?.file.path).toBe('src/pay.ts');
    expect(groupedFiles.spotOf('2-1')).toBeUndefined();
  });

  it('have no place for a card that is not on the map', () => {
    const { spotOf } = reviewOf(changeInFolders()).groupedFiles;

    expect(spotOf('9-9')).toBeUndefined();
    expect(spotOf(undefined)).toBeUndefined();
  });

  it('are none, without links, in a change without a card', () => {
    const { groups, links } = reviewOf(packageOf()).groupedFiles;

    expect([groups, links]).toEqual([[], []]);
  });
});
