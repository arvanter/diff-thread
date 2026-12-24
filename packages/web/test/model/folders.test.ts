import { FactKind, type SymbolId, type Walkthrough } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { codeKey } from '../../src/model/code-refs.js';
import type { Folder, FolderLevel } from '../../src/model/folders.js';
import { reviewOf } from '../../src/model/review.js';
import { MapNodeKind } from '../../src/model/story-tree.js';
import { FIXTURE_NAMES, walkthroughOfFixture } from '../helpers/fixtures.js';
import { linksBetween } from '../helpers/linked.js';
import { markedFile } from '../helpers/marked-file.js';
import {
  added,
  fullStep,
  hunkOf,
  modified,
  packageOf,
  removed,
  sharedStep,
  story,
  symbolAt,
  symbolIn,
  unchanged,
} from '../helpers/review-package.js';

/** `src/pay/send` is `send` in `src/pay/send.ts`. */

const linked = linksBetween(symbolIn);

function levelsOf(walkthrough: Partial<Walkthrough>): FolderLevel[] {
  return reviewOf(packageOf(walkthrough)).folderLevels;
}

function levelsWith(...paths: string[]): FolderLevel[] {
  return levelsOf({ stories: paths.map((path) => story(modified(symbolIn(path)))) });
}

const pathsAt = (levels: readonly FolderLevel[]): string[][] =>
  levels.map(({ folders }) => folders.map(({ path }) => path));

const cardsIn = ({ cards }: Folder): string[] =>
  cards.map(({ node }) => `${node.code.symbol.qualifiedName} ${node.id}`);

function onlyLevel(levels: readonly FolderLevel[]): FolderLevel {
  const [level, ...more] = levels;

  if (level === undefined || more.length > 0) {
    throw new Error(`There are ${String(levels.length)} levels.`);
  }

  return level;
}

describe('the levels of folders', () => {
  it.each([
    [
      'right below the folder that all the code shares',
      ['src/a/x', 'src/b/y'],
      [['src/a', 'src/b']],
    ],
    [
      'the folder that all the code shares beside its own folders',
      ['src/a', 'src/b/y'],
      [['src', 'src/b']],
    ],
    ['one box when all the code is in one folder', ['src/a/x', 'src/a/y'], [['src/a']]],
    ['one box when all the code is in the top folder', ['x', 'y'], [['']]],
    ['the top folder beside others', ['x', 'src/y'], [['', 'src']]],
    [
      'a file higher up than the level in the box of its own folder',
      ['src/x', 'src/a/y', 'src/a/b/z'],
      [
        ['src', 'src/a'],
        ['src', 'src/a', 'src/a/b'],
      ],
    ],
    [
      'no level with the same cards in each box as the one below it, which says more',
      ['packages/core/src/a/x', 'packages/web/src/b/y', 'packages/web/src/c/z'],
      [
        ['packages/core/src', 'packages/web/src'],
        ['packages/core/src/a', 'packages/web/src/b', 'packages/web/src/c'],
      ],
    ],
    [
      'folders by the parts of their paths, each before the ones inside it',
      ['app-core/x', 'app/x/z', 'app/z', 'app-core/a/x', 'App/x'],
      [
        ['App', 'app', 'app-core'],
        ['App', 'app', 'app/x', 'app-core', 'app-core/a'],
      ],
    ],
  ])('are %s', (_, paths, expected) => {
    expect(pathsAt(levelsWith(...paths))).toEqual(expected);
  });

  it('are none without a card', () => {
    expect(levelsOf({ stories: [] })).toEqual([]);
  });

  it('say which folder has only the files next to its own folders', () => {
    const [level] = levelsWith('src/x', 'src/a/y', 'src/a-b/z');

    expect(level?.folders.map(({ path, hasFoldersInside }) => [path, hasFoldersInside])).toEqual([
      ['src', true],
      ['src/a', false],
      ['src/a-b', false],
    ]);
  });
});

describe('the cards of a folder', () => {
  it('are by file, and in the order of the stories in a file', () => {
    const inFile = (file: string, name: string): SymbolId => symbolAt(file, name);
    const { folders } = onlyLevel(
      levelsOf({
        stories: [
          story(
            modified(inFile('src/b.ts', 'late')),
            fullStep(modified(inFile('src/a.ts', 'z')), 1),
          ),
          story(modified(inFile('src/a.ts', 'y')), fullStep(modified(inFile('src/b.ts', 'a')), 1)),
        ],
      }),
    );

    expect(folders.map(cardsIn)).toEqual([['z 1-1', 'y 2-0', 'late 1-0', 'a 2-1']]);
  });

  it('have no tag, and unchanged code once, which every story’s card for it leads to', () => {
    const shared = symbolIn('src/log/log');
    const levels = levelsOf({
      stories: [
        story(modified(symbolIn('src/pay/pay')), {
          ...fullStep(modified(symbolIn('src/log/write')), 1),
          via: [shared],
        }),
        story(modified(symbolIn('src/pay/refund')), sharedStep(symbolIn('src/pay/pay'), 0), {
          ...fullStep(modified(symbolIn('src/log/store')), 1),
          via: [shared],
        }),
      ],
      context: { symbols: [unchanged(shared, 4)], edges: [], frontier: [] },
    });
    const { folders, spotOf } = onlyLevel(levels);
    const [log] = folders;

    expect(folders.map(cardsIn)).toEqual([
      ['log 1-1', 'store 2-3', 'write 1-2'],
      ['pay 1-0', 'refund 2-0'],
    ]);
    expect(log?.cards.map(({ story: number }) => number)).toEqual([1, 2, 1]);
    expect(spotOf('1-1')).toEqual({ folder: log, card: '1-1' });
    expect(spotOf('2-2')).toEqual({ folder: log, card: '1-1' });
    expect(spotOf('2-1')).toBeUndefined();
    expect(spotOf(undefined)).toBeUndefined();
  });

  it('are where the code is now, and removed code where it was', () => {
    const { hunk } = markedFile('src/new/pay.ts', [' kept', '-old']);
    const moved = modified(symbolIn('src/new/pay'), hunk());
    const { folders } = onlyLevel(
      levelsOf({
        stories: [
          story({ ...moved, oldFilePath: 'src/old/pay.ts' }),
          story({ ...removed(symbolIn('src/new/fee')), oldFilePath: 'src/old/fee.ts' }),
        ],
      }),
    );

    expect(folders.map((folder) => [folder.path, cardsIn(folder)])).toEqual([
      ['src/new', ['pay 1-0']],
      ['src/old', ['fee 2-0']],
    ]);
  });

  it('stand in a grid with about twice as many rows as columns, as a card is wider than it is high', () => {
    const { folders } = onlyLevel(
      levelsWith(...Array.from({ length: 5 }, (_, i) => `src/f${String(i)}`)),
    );

    expect(folders[0]?.cards.map(({ node }) => [node.column, node.row])).toEqual([
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
      [0, 2],
    ]);
  });

  it('has at most six of them next to each other', () => {
    const { folders } = onlyLevel(
      levelsWith(...Array.from({ length: 100 }, (_, i) => `src/f${String(i)}`)),
    );
    const columns = folders[0]?.cards.map(({ node }) => node.column) ?? [];

    expect(Math.max(...columns)).toBe(5);
  });
});

describe('what a folder says', () => {
  it('counts its changed code and lines, and the cards with a warning, changed or not', () => {
    const helper = symbolIn('src/a/helper');
    const { folders } = onlyLevel(
      levelsOf({
        stories: [
          story(modified(symbolIn('src/a/x'), hunkOf('src/a/x.ts', 3, 1)), {
            ...fullStep(added(symbolIn('src/b/y'), hunkOf('src/b/y.ts', 2, 0)), 1),
            via: [helper],
          }),
          story(modified(symbolIn('src/a/z'), hunkOf('src/a/z.ts', 1, 1))),
        ],
        context: { symbols: [unchanged(helper, 4)], edges: [], frontier: [] },
        facts: [
          { kind: FactKind.gap, symbol: symbolIn('src/a/x') },
          { kind: FactKind.gap, symbol: helper },
          { kind: FactKind.callersNotUpdated, symbol: symbolIn('src/a/z') },
          { kind: FactKind.noChangedTest, symbol: symbolIn('src/b/y') },
        ],
      }),
    );

    expect(
      folders.map(({ pieces, lines, warnings }) => [
        pieces.map(({ change }) => change.symbol.qualifiedName),
        lines,
        warnings,
      ]),
    ).toEqual([
      [
        ['x', 'z'],
        { added: 4, removed: 2 },
        [
          { kind: FactKind.callersNotUpdated, cards: 1 },
          { kind: FactKind.gap, cards: 2 },
        ],
      ],
      [['y'], { added: 2, removed: 0 }, []],
    ]);
  });

  it('counts for “Show only” the cards that are there, so shared code once', () => {
    const helper = symbolIn('src/helper');
    const { mapFacts } = onlyLevel(
      levelsOf({
        stories: [
          story(modified(symbolIn('src/x')), {
            ...fullStep(modified(symbolIn('src/y')), 1),
            via: [helper],
          }),
          story(modified(symbolIn('src/z')), {
            ...fullStep(modified(symbolIn('src/w')), 1),
            via: [helper],
          }),
        ],
        context: { symbols: [unchanged(helper, 4)], edges: [], frontier: [] },
        facts: [{ kind: FactKind.widelyUsed, symbol: helper, users: 4 }],
      }),
    );

    expect(mapFacts.map(({ kind, cards }) => [kind, cards.length])).toEqual([
      [FactKind.widelyUsed, 1],
    ]);
  });
});

const usesOf = ({ folders }: FolderLevel): string[] =>
  folders.flatMap(({ uses }) =>
    uses.map(
      ({ from, to, links, isOldUse }) =>
        `${from.path} ${String(links.length)} ${to.path}${isOldUse ? ' old' : ''}`,
    ),
  );

describe('the links between folders', () => {
  it('count each two pieces of code with a card once for each direction', () => {
    const paths = ['src/a/x', 'src/a/y', 'src/b/z', 'src/c/w'];
    const level = onlyLevel(
      levelsOf({
        stories: paths.map((path) => story(modified(symbolIn(path)))),
        edgeUses: linked(
          'src/a/x > src/c/w',
          'src/a/x > src/b/z',
          'src/a/x > src/b/z',
          'src/a/y > src/b/z',
          'src/a/x > src/a/y',
          'src/b/z > src/a/x',
          'src/b/z > src/far/away',
          'src/far/away > src/b/z',
        ),
      }),
    );

    expect(usesOf(level)).toEqual(['src/a 2 src/b', 'src/a 1 src/c', 'src/b 1 src/a']);
  });

  it('are old only when the old code alone had all of them', () => {
    const paths = ['src/a/x', 'src/a/y', 'src/b/z', 'src/c/w'];
    const level = onlyLevel(
      levelsOf({
        stories: paths.map((path) => story(modified(symbolIn(path)))),
        edgeUses: linked('src/a/x - src/b/z', 'src/a/y > src/b/z', 'src/a/x - src/c/w'),
      }),
    );

    expect(usesOf(level)).toEqual(['src/a 2 src/b', 'src/a 1 src/c old']);
  });
});

describe('the folders of the fixtures', () => {
  it.each(FIXTURE_NAMES)('hold each card of %s once at every level', (name) => {
    const { trees, folderLevels } = reviewOf(packageOf(walkthroughOfFixture(name)));
    const nodes = trees
      .flatMap((tree) => tree.nodes)
      .filter(({ kind }) => kind !== MapNodeKind.tag);
    const codes = new Set(nodes.map(({ code }) => codeKey(code)));

    for (const { folders, spotOf } of folderLevels) {
      const cards = folders.flatMap((folder) => folder.cards.map(({ node }) => node));

      expect(cards).toHaveLength(codes.size);
      expect(new Set(cards.map(({ code }) => codeKey(code)))).toEqual(codes);
      expect(nodes.filter(({ id }) => spotOf(id) === undefined)).toEqual([]);
    }

    expect(folderLevels.length > 0).toBe(nodes.length > 0);
  });
});
