import type { SymbolId } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { folderLayoutOf, type FolderLayout } from '../../src/map/folder-layout.js';
import { pathOnFolders, type PathOnFolders } from '../../src/map/path-on-folders.js';
import { codeKey } from '../../src/model/code-refs.js';
import { PickedKind, type Picked } from '../../src/model/paths.js';
import { reviewOf, type Review } from '../../src/model/review.js';
import { linksBetween } from '../helpers/linked.js';
import { FIXTURE_NAMES, walkthroughOfFixture } from '../helpers/fixtures.js';
import {
  modified,
  packageOf,
  sharedStep,
  story,
  symbolIn,
  unchanged,
} from '../helpers/review-package.js';

/** `a/x` is `x` in `src/a/x.ts`. */
const at = (path: string): SymbolId => symbolIn(`src/${path}`);

interface Shown {
  review: Review;
  layout: FolderLayout;
  pathFrom: (path: string) => PathOnFolders;
  /** Of the links from one folder to another. */
  pathBetween: (from: string, to: string) => PathOnFolders;
}

/** Each piece in a story of its own; `log` in `src/lib` is unchanged and has no card. */
function mapOf(
  pieces: readonly string[],
  links: readonly string[],
  open: readonly string[],
): Shown {
  const review = reviewOf(
    packageOf({
      stories: pieces.map((path) => story(modified(at(path)))),
      context: { symbols: [unchanged(at('lib/log'), 3)], edges: [], frontier: [] },
      edgeUses: linksBetween(at)(...links),
    }),
  );
  const folders = review.folderLevels[0]?.folders ?? [];
  const layout = folderLayoutOf(folders, {
    isOpen: ({ path }) => open.includes(path.replace('src/', '')),
    ofCard: () => ({ width: 200, height: 40 }),
  });

  const pathOf = (picked: Picked | undefined): PathOnFolders => {
    if (picked === undefined) {
      throw new Error('There is no such code or link.');
    }

    return pathOnFolders(layout, review.pathOf(picked));
  };

  return {
    review,
    layout,
    pathFrom: (path) => {
      const code = folders
        .flatMap(({ cards }) => cards.map(({ node }) => node.code))
        .find(({ symbol }) => symbol.filePath === `src/${path}.ts`);

      return pathOf(code && { kind: PickedKind.code, code });
    },
    pathBetween: (from, to) => {
      const use = folders
        .flatMap(({ uses }) => uses)
        .find((found) => found.from.path === `src/${from}` && found.to.path === `src/${to}`);

      return pathOf(
        use && {
          kind: PickedKind.folders,
          from: use.from.path,
          to: use.to.path,
          links: use.links,
        },
      );
    },
  };
}

const kindsOf = ({ lines }: PathOnFolders): string[] =>
  lines.map(({ kind, isOldUse }) => `${kind}${isOldUse ? ' old' : ''}`);

const closedOn = ({ closedFolders }: PathOnFolders): string[] =>
  [...closedFolders].map(({ path }) => path);

const PIECES = ['a/x', 'a/y', 'b/z', 'c/w'];
const LINKS = ['a/x > a/y', 'a/y > b/z', 'b/z > c/w'];

describe('a path on open folders', () => {
  const { layout, pathFrom, pathBetween } = mapOf(PIECES, LINKS, ['a', 'b', 'c']);

  it('has its cards and a line for each link, also inside a folder', () => {
    const path = pathFrom('b/z');

    expect([...path.cards].sort()).toEqual(['1-0', '2-0', '3-0', '4-0']);
    expect(kindsOf(path)).toEqual(['link', 'link', 'link']);
    expect(closedOn(path)).toEqual([]);
  });

  it('starts and ends each line at its cards', () => {
    const [box] = layout.folders;
    const [, second] = box?.cards ?? [];
    const [line, ...more] = pathBetween('a', 'b').lines;
    const start = line?.line.split(/[MC ]/u).slice(1, 3).map(Number);

    expect(more).toEqual([]);
    expect(start?.[1]).toBeGreaterThanOrEqual(second?.y ?? NaN);
    expect(start?.[1]).toBeLessThanOrEqual((second?.y ?? NaN) + 40);
  });

  it('has only the links between two folders when those are followed', () => {
    const path = pathBetween('a', 'b');

    expect([...path.cards]).toEqual(['2-0', '3-0']);
    expect(kindsOf(path)).toEqual(['link']);
  });

  it('gives each line between two cards with the story of the first one, to open it', () => {
    const { cardLinks } = pathFrom('b/z');

    expect(
      cardLinks.map(({ from, to, story: number }) => [
        from.code.symbol.qualifiedName,
        to.code.symbol.qualifiedName,
        number,
      ]),
    ).toEqual([
      ['x', 'y', 1],
      ['y', 'z', 2],
      ['z', 'w', 3],
    ]);
  });
});

describe('a path on closed folders', () => {
  it('lights the counted line between two of them, and not a second one', () => {
    const { layout, pathFrom } = mapOf(PIECES, LINKS, []);
    const path = pathFrom('b/z');

    expect(path.lines.map(({ line, head }) => ({ line, head }))).toEqual(
      layout.lines.map(({ line, head }) => ({ line, head })),
    );
    expect(kindsOf(path)).toEqual(['link', 'link']);
    expect([...path.cards]).toEqual([]);
    expect(path.cardLinks).toEqual([]);
  });

  it('leaves the counted line between two others as it is', () => {
    const { pathBetween } = mapOf(PIECES, LINKS, []);

    expect(kindsOf(pathBetween('a', 'b'))).toEqual(['link']);
  });

  it('goes behind the boxes only between two of them', () => {
    const links = [...LINKS, 'c/w > lib/log', 'lib/log > a/x'];
    const kindsBehind = (open: readonly string[]): string[] =>
      [...mapOf(PIECES, links, open).pathFrom('b/z').behind].map(({ kind }) => kind);

    expect(kindsBehind([])).toEqual(['link', 'link', 'through']);
    expect(kindsBehind(['c'])).toEqual(['link']);
    expect(kindsBehind(['a', 'b', 'c'])).toEqual([]);
  });

  it('has the ones with code on it, and how many of their changed pieces are', () => {
    const { pathBetween } = mapOf(PIECES, LINKS, ['c']);
    const path = pathBetween('a', 'b');

    expect(closedOn(path)).toEqual(['src/a', 'src/b']);
    expect([...path.piecesIn].map(([{ path: name }, count]) => [name, count])).toEqual([
      ['src/a', 1],
      ['src/b', 1],
    ]);
  });

  it('draws from a card to the box of a closed folder, and the other way', () => {
    const { layout, pathFrom } = mapOf(PIECES, LINKS, ['b']);
    const path = pathFrom('b/z');
    const [, open] = layout.folders;
    const card = open?.cards[0];

    expect(kindsOf(path)).toEqual(['link', 'link']);
    expect(path.cardLinks).toEqual([]);
    expect(
      path.lines[1]?.line.startsWith(`M${String((open?.x ?? 0) + (card?.x ?? 0) + 200)} `),
    ).toBe(true);
  });

  it('says that a line is old only when all the links of the path on it are', () => {
    const links = ['a/x - b/z', 'a/y > b/z', 'b/z - c/w'];
    const { pathFrom } = mapOf(PIECES, links, []);

    expect(kindsOf(pathFrom('b/z'))).toEqual(['link', 'link old']);
    expect(kindsOf(pathFrom('a/x'))).toEqual(['link old', 'link old']);
  });

  it('has no line for a link inside one of them', () => {
    const { pathFrom } = mapOf(['a/x', 'a/y', 'b/z'], ['a/x > a/y'], []);

    expect(pathFrom('a/x').lines).toEqual([]);
  });
});

describe('a path through code without a card', () => {
  const links = ['a/x > lib/log', 'lib/log > b/z'];

  it.each([
    ['cards', ['a', 'b']],
    ['closed folders', []],
  ])('has one line between the %s before and after it', (_what, open) => {
    const path = mapOf(['a/x', 'b/z'], links, open).pathFrom('a/x');

    expect(kindsOf(path)).toEqual(['through']);
    expect(path.withoutCard).toBe(1);
    expect(path.cardLinks).toEqual([]);
  });
});

describe('unchanged code with a card in two stories', () => {
  it('has one card here, which every line goes to', () => {
    const past = (path: string) => ({ ...sharedStep(at(path), 1), via: [at('lib/log')] });
    const { folderLevels, pathOf } = reviewOf(
      packageOf({
        stories: [
          story(modified(at('a/x')), {
            ...past('b/z'),
          }),
          story(modified(at('a/y')), past('b/z')),
          story(modified(at('b/z'))),
        ],
        context: { symbols: [unchanged(at('lib/log'), 3)], edges: [], frontier: [] },
        edgeUses: linksBetween(at)('a/x > lib/log', 'a/y > lib/log', 'lib/log > b/z'),
      }),
    );
    const folders = folderLevels[0]?.folders ?? [];
    const layout = folderLayoutOf(folders, {
      isOpen: () => true,
      ofCard: () => ({ width: 200, height: 40 }),
    });
    const code = folders
      .flatMap(({ cards }) => cards.map(({ node }) => node.code))
      .find(({ symbol }) => symbol.qualifiedName === 'log');
    const path = code && pathOnFolders(layout, pathOf({ kind: PickedKind.code, code }));

    expect(path && [...path.cards]).toHaveLength(4);
    expect(path && kindsOf(path)).toEqual(['link', 'link', 'link']);
    expect(path?.withoutCard).toBe(0);
  });
});

describe('the path of every piece in the fixtures', () => {
  it.each(FIXTURE_NAMES)('has all its code on cards or in closed folders: %s', (name) => {
    const { folderLevels, pathOf } = reviewOf(packageOf(walkthroughOfFixture(name)));

    for (const { folders } of folderLevels) {
      const [first] = folders;
      const layout = folderLayoutOf(folders, {
        isOpen: (folder) => folder !== first,
        ofCard: () => ({ width: 200, height: 40 }),
      });

      for (const { node } of folders.flatMap(({ cards }) => cards)) {
        const path = pathOf({ kind: PickedKind.code, code: node.code });
        const shown = pathOnFolders(layout, path);
        const keys = new Set(path.codes.map(codeKey));
        const inFirst = first?.cards.filter((card) => keys.has(codeKey(card.node.code))) ?? [];

        expect(shown.cards.size + inFirst.length + shown.withoutCard).toBe(path.codes.length);
        expect(shown.closedFolders.size).toBe(inFirst.length > 0 ? 1 : 0);
      }
    }
  });
});
