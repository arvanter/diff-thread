import { describe, expect, it } from 'vitest';
import { cardLinks, type LinkedCards } from '../../src/model/card-links.js';
import { fileGroups, type FileGroup } from '../../src/model/file-groups.js';
import {
  fileLinks,
  groupLinks,
  type FileLink,
  type GroupLink,
} from '../../src/model/group-links.js';
import { madeUpChange } from '../helpers/made-up-change.js';
import { mapByFolderChange } from '../helpers/map-by-folder-change.js';

/** With the links inside them, `a` and `b` are a group each, and `c` has no link. */
const CARDS = ['a/a1', 'a/a2', 'b/b1', 'b/b2', 'c/c1'];

const nameOf = ({ namedAfter }: FileGroup): string | undefined =>
  namedAfter?.node.code.symbol.qualifiedName;

const endsOf = (links: readonly LinkedCards[]): string[] =>
  links.map(({ from, to }) =>
    [from, to].map(({ node }) => node.code.symbol.qualifiedName).join(' > '),
  );

const INSIDE = ['a/a1 > a/a2', 'a/a2 > a/a1', 'b/b1 > b/b2', 'b/b2 > b/b1'];

function linksOfGroups(...between: string[]): GroupLink[] {
  const { codes, links } = madeUpChange(CARDS, ...INSIDE, ...between);

  return groupLinks(fileGroups(codes, links), links);
}

describe('the links between two groups', () => {
  it('are one entry, with the links of both directions', () => {
    const [entry, ...others] = linksOfGroups('b/b2 > a/a1', 'a/a2 > b/b1', 'b/b1 > a/a1');

    expect(others).toEqual([]);
    expect([entry?.first, entry?.second].map((group) => group?.files[0]?.path)).toEqual([
      'src/a.ts',
      'src/b.ts',
    ]);
    expect(endsOf(entry?.toSecond ?? [])).toEqual(['a2 > b1']);
    expect(endsOf(entry?.toFirst ?? [])).toEqual(['b1 > a1', 'b2 > a1']);
  });

  it('are none for links inside a group', () => {
    expect(linksOfGroups()).toEqual([]);
  });

  it('are old ones when all of them are, in both directions', () => {
    const isOld = (...between: string[]): boolean[] =>
      linksOfGroups(...between).map(({ isOldUse }) => isOldUse);

    expect(isOld('a/a1 - b/b1', 'b/b2 - a/a1')).toEqual([true]);
    expect(isOld('a/a1 - b/b1', 'a/a2 > b/b1')).toEqual([false]);
    expect(isOld('a/a1 - b/b1', 'b/b2 > a/a1')).toEqual([false]);
  });

  it('run through code without a card when all of them do, in both directions', () => {
    const past = ['a/a1 > none/x', 'none/x > b/b1'];
    const isThrough = (...between: string[]): boolean[] =>
      linksOfGroups(...past, ...between).map((entry) => entry.isThrough);

    expect(isThrough()).toEqual([true]);
    expect(isThrough('a/a2 > b/b1')).toEqual([false]);
    expect(isThrough('b/b1 > a/a2')).toEqual([false]);
  });

  it('are in the order of the groups, for the first one and then for the second', () => {
    const { codes, links } = madeUpChange(
      [...CARDS, 'c/c2'],
      ...INSIDE,
      'c/c1 > c/c2',
      'c/c2 > c/c1',
      'c/c1 > b/b1',
      'c/c1 > a/a1',
      'b/b1 > a/a1',
    );
    const entries = groupLinks(fileGroups(codes, links), links);

    expect(
      entries.map(({ first, second }) => [first.files[0]?.path, second.files[0]?.path]),
    ).toEqual([
      ['src/a.ts', 'src/b.ts'],
      ['src/a.ts', 'src/c.ts'],
      ['src/b.ts', 'src/c.ts'],
    ]);
  });
});

describe('the links between two files of a group', () => {
  const CODE = ['a/a1', 'a/a2', 'b/b1', 'b/b2', 'c/c1', 'd/d1', 'e/e1'];

  /** With these alone `a`, `b` and `c` are one group, and `d` with `e` another. */
  const TOGETHER = ['a/a1 > b/b1', 'b/b1 > c/c1', 'd/d1 > e/e1'];

  function linksOfFiles(...more: string[]): FileLink[] {
    const { codes, links } = madeUpChange(CODE, ...TOGETHER);
    const [group] = fileGroups(codes, links);

    return group === undefined
      ? []
      : fileLinks(group, madeUpChange(CODE, ...TOGETHER, ...more).links);
  }

  const pathsOf = (entries: readonly FileLink[]): string[][] =>
    entries.map(({ first, second }) => [first.path, second.path]);

  it('are one entry for each two files, in the order of the files', () => {
    const entries = linksOfFiles('c/c1 > a/a2', 'b/b2 > a/a1');

    expect(pathsOf(entries)).toEqual([
      ['src/a.ts', 'src/b.ts'],
      ['src/a.ts', 'src/c.ts'],
      ['src/b.ts', 'src/c.ts'],
    ]);
    expect(entries.map(({ toSecond }) => endsOf(toSecond))).toEqual([['a1 > b1'], [], ['b1 > c1']]);
    expect(entries.map(({ toFirst }) => endsOf(toFirst))).toEqual([['b2 > a1'], ['c1 > a2'], []]);
  });

  it('are none inside one file, and none to another group', () => {
    const entries = linksOfFiles('a/a1 > a/a2', 'a/a2 > a/a1', 'a/a1 > d/d1');

    expect(pathsOf(entries)).toEqual([
      ['src/a.ts', 'src/b.ts'],
      ['src/b.ts', 'src/c.ts'],
    ]);
  });

  it('are old ones, or run through code without a card, when all of them do', () => {
    const between = (...more: string[]): Pick<FileLink, 'isOldUse' | 'isThrough'>[] =>
      linksOfFiles(...more)
        .filter(({ first, second }) => first.path === 'src/a.ts' && second.path === 'src/c.ts')
        .map(({ isOldUse, isThrough }) => ({ isOldUse, isThrough }));

    expect(between('a/a1 - c/c1')).toEqual([{ isOldUse: true, isThrough: false }]);
    expect(between('a/a1 - c/c1', 'c/c1 > a/a2')).toEqual([{ isOldUse: false, isThrough: false }]);
    expect(between('a/a1 > none/x', 'none/x > c/c1')).toEqual([
      { isOldUse: false, isThrough: true },
    ]);
  });
});

describe('the links between the groups of the change that brought the map by folder', () => {
  const { codes, connections } = mapByFolderChange();
  const links = cardLinks(codes, connections);
  const entries = groupLinks(fileGroups(codes, links), links);

  it('are 29: 11 go both ways, 2 run only through code without a card, and 1 is old', () => {
    expect(entries).toHaveLength(29);
    expect(
      entries.filter(({ toFirst, toSecond }) => toFirst.length > 0 && toSecond.length > 0),
    ).toHaveLength(11);
    expect(entries.filter(({ isThrough }) => isThrough)).toHaveLength(2);
    expect(entries.filter(({ isOldUse }) => isOldUse)).toHaveLength(1);
  });

  it('are as many each way as listed here', () => {
    expect(
      entries.map(
        ({ first, second, toSecond, toFirst }) =>
          `${nameOf(first) ?? ''} ${String(toSecond.length)} ${String(toFirst.length)} ${nameOf(second) ?? ''}`,
      ),
    ).toEqual([
      'Folder 0 15 AnyLayout',
      'Folder 1 7 PathLineKind',
      'Folder 4 11 MapState',
      'Folder 5 0 MapLayout',
      'Folder 3 13 MapByFolder',
      'Folder 0 4 PickedKind',
      'Folder 7 7 countWithFact',
      'Folder 0 3 MapLegendProps',
      'AnyLayout 11 0 PathLineKind',
      'AnyLayout 24 4 MapState',
      'AnyLayout 6 0 MapLayout',
      'AnyLayout 5 12 MapByFolder',
      'AnyLayout 3 1 PickedKind',
      'AnyLayout 1 1 countWithFact',
      'PathLineKind 9 0 MapLayout',
      'PathLineKind 0 4 MapByFolder',
      'PathLineKind 0 2 PickedKind',
      'PathLineKind 0 4 MapLegendProps',
      'MapState 0 16 MapByFolder',
      'MapState 9 6 PickedKind',
      'MapState 1 5 countWithFact',
      'MapLayout 0 3 MapByFolder',
      'MapLayout 0 1 PickedKind',
      'MapLayout 0 3 countWithFact',
      'MapByFolder 5 0 PickedKind',
      'MapByFolder 1 4 countWithFact',
      'MapByFolder 1 0 MapLegendProps',
      'PickedKind 0 1 countWithFact',
      'PickedKind 0 5 MapLegendProps',
    ]);
  });

  it('are the same with the links turned around', () => {
    const turned = [...links].reverse();

    expect(groupLinks(fileGroups(codes, links), turned)).toEqual(entries);
  });
});
