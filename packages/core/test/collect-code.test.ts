import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  bucketMechanical,
  collectCode,
  mapHunksToSymbols,
  type CollectCodeOptions,
} from '../src/pipeline/index.js';
import {
  ChangeKind,
  FileDiffStatus,
  LeftOutReason,
  MAX_CONTENT_BYTES,
  MechanicalReason,
  SCHEMA_VERSION,
  Side,
  StoryStepType,
  SymbolKind,
  type DiffHunk,
  type FileDiff,
  type MechanicalChange,
  type ReviewPackage,
  type SetAsideFile,
  type Story,
  type SymbolRanges,
  type Walkthrough,
} from '../src/types/index.js';
import { changedFiles, inMemoryChange, type Files } from './helpers/in-memory-change.js';
import { symbolOf } from './helpers/story-graph.js';

type Contents = Readonly<Record<string, string | Uint8Array>>;
type Collected = Pick<ReviewPackage, 'sources' | 'setAside'>;

interface Change {
  base?: Contents;
  head?: Contents;
  /** Base path → head path. */
  renames?: Readonly<Record<string, string>>;
  /** Changed files whose diff can't be made from their text. */
  extraFiles?: readonly FileDiff[];
  /** `symbolRanges`: each symbol, as `path#name`, with its places, as `side path`. */
  symbols?: Readonly<Record<string, readonly string[]>>;
  /** Paths whose changed lines a story shows. */
  inStories?: readonly string[];
  mechanicalChanges?: readonly MechanicalChange[];
}

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function writeSide(folder: string, contents: Contents): void {
  mkdirSync(folder);

  for (const [path, content] of Object.entries(contents)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), content);
  }
}

function asText(contents: Contents): Files {
  return Object.fromEntries(
    Object.entries(contents).map(([path, content]) => [path, Buffer.from(content).toString()]),
  );
}

function rangesOf(symbols: Change['symbols']): SymbolRanges[] {
  return Object.entries(symbols ?? {}).map(([name, places]) => ({
    symbol: symbolOf(name),
    ranges: places.map((place) => {
      const [side, filePath = ''] = place.split(' ');

      return {
        side: side === Side.base ? Side.base : Side.head,
        filePath,
        startLine: 1,
        endLine: 1,
      };
    }),
  }));
}

function storyOf(hunks: DiffHunk[]): Story {
  const symbol = symbolOf('src/shown.ts#shown');

  return {
    entryPoint: symbol,
    steps: [
      {
        type: StoryStepType.full,
        depth: 0,
        step: {
          symbolChange: {
            symbol,
            kind: SymbolKind.function,
            change: ChangeKind.modified,
            signature: '',
            hunks,
          },
          incoming: [],
          outgoing: [],
          inputTypes: [],
          outputTypes: [],
          hasChangedTypes: false,
        },
      },
    ],
  };
}

function walkthroughOf(change: Change, files: readonly FileDiff[]): Walkthrough {
  const shown = files.filter((file) => change.inStories?.includes(file.newPath));

  return {
    schemaVersion: SCHEMA_VERSION,
    repos: [{ id: 'repo' }],
    stories: shown.map((file) => storyOf(file.hunks)),
    mechanicalChanges: [...(change.mechanicalChanges ?? [])],
    testChanges: [],
    unresolvedTestImports: [],
    context: { symbols: [], edges: [], frontier: [] },
    unresolvedEdges: [],
    edgeUses: [],
    facts: [],
    symbolRanges: rangesOf(change.symbols),
    unclassifiedChanges: [],
    metadata: {
      baseRef: 'main',
      headRef: 'HEAD',
      baseCommit: 'a',
      headCommit: 'b',
      project: 'tsconfig.json',
      warnings: [],
    },
  };
}

function optionsFor(change: Change): CollectCodeOptions {
  const { base = {}, head = {}, renames = {}, extraFiles = [] } = change;
  const root = mkdtempSync(join(tmpdir(), 'diffthread-collect-code-'));
  const checkouts = { [Side.base]: join(root, 'base'), [Side.head]: join(root, 'head') };

  roots.push(root);
  writeSide(checkouts.base, base);
  writeSide(checkouts.head, head);

  const own = new Set(extraFiles.flatMap((file) => [file.oldPath, file.newPath]));
  const files = [
    ...changedFiles({ base: asText(base), head: asText(head), renames }).filter(
      (file) => !own.has(file.newPath),
    ),
    ...extraFiles,
  ];

  return { walkthrough: walkthroughOf(change, files), files, checkouts };
}

function collect(change: Change): Promise<Collected> {
  return collectCode(optionsFor(change));
}

function hunkless(
  path: string,
  file: Partial<Pick<FileDiff, 'oldPath' | 'status' | 'binary'>> = {},
): FileDiff {
  return {
    repoId: 'repo',
    oldPath: path,
    newPath: path,
    status: FileDiffStatus.modified,
    binary: false,
    ...file,
    hunks: [],
  };
}

function pathsOf(files: readonly SetAsideFile[]): string[] {
  return files.map((file) => file.filePath);
}

function changedLines(file: SetAsideFile | undefined): string[] {
  return file !== undefined && 'hunks' in file
    ? file.hunks.flatMap((hunk) => hunk.lines).filter((line) => !line.startsWith(' '))
    : ['no hunks'];
}

const LATIN_1 = Uint8Array.from([0x61, 0x20, 0x3d, 0x20, 0x27, 0xe9, 0x27, 0x0a]);
const BINARY = Uint8Array.from([0x47, 0x49, 0x46, 0x00, 0x01, 0x0a]);

describe('collectCode: sources', () => {
  it('gives a changed file, an unchanged one and a linked template in full, on both sides', async () => {
    const { sources } = await collect({
      base: {
        'src/a.ts': 'export const a = 1;\nexport const rest = 0;\n',
        'src/b.ts': 'b\n',
        'src/card.html': '<p>1</p>\n',
        'src/unnamed.ts': 'c\n',
      },
      head: {
        'src/a.ts': 'export const a = 2;\nexport const rest = 0;\n',
        'src/b.ts': 'b\n',
        'src/card.html': '<p>2</p>\n',
        'src/unnamed.ts': 'c\n',
      },
      symbols: {
        'src/a.ts#a': ['base src/a.ts', 'head src/a.ts'],
        'src/b.ts#b': ['base src/b.ts', 'head src/b.ts'],
        'src/card.ts#Card.<template>': ['base src/card.html', 'head src/card.html'],
      },
    });

    expect(sources).toEqual([
      {
        repoId: 'repo',
        base: { filePath: 'src/a.ts', text: 'export const a = 1;\nexport const rest = 0;\n' },
        head: { filePath: 'src/a.ts', text: 'export const a = 2;\nexport const rest = 0;\n' },
      },
      {
        repoId: 'repo',
        base: { filePath: 'src/b.ts', text: 'b\n' },
        head: { filePath: 'src/b.ts', text: 'b\n' },
      },
      {
        repoId: 'repo',
        base: { filePath: 'src/card.html', text: '<p>1</p>\n' },
        head: { filePath: 'src/card.html', text: '<p>2</p>\n' },
      },
    ]);
  });

  it('gives an added file after only, a deleted one before only, and a renamed one under both paths', async () => {
    const { sources } = await collect({
      base: { 'src/gone.ts': 'gone\n', 'src/old.ts': 'one\ntwo\nthree\n' },
      head: { 'src/fresh.ts': 'fresh\n', 'src/moved.ts': 'one\ntwo\n3\n' },
      renames: { 'src/old.ts': 'src/moved.ts' },
      symbols: {
        'src/fresh.ts#fresh': ['head src/fresh.ts'],
        'src/gone.ts#gone': ['base src/gone.ts'],
        'src/moved.ts#one': ['base src/old.ts', 'head src/moved.ts'],
      },
    });

    expect(sources).toEqual([
      { repoId: 'repo', head: { filePath: 'src/fresh.ts', text: 'fresh\n' } },
      { repoId: 'repo', base: { filePath: 'src/gone.ts', text: 'gone\n' } },
      {
        repoId: 'repo',
        base: { filePath: 'src/old.ts', text: 'one\ntwo\nthree\n' },
        head: { filePath: 'src/moved.ts', text: 'one\ntwo\n3\n' },
      },
    ]);
  });

  it('gives a renamed file its base side also when only its new code is named', async () => {
    const { sources } = await collect({
      base: { 'src/old.ts': 'one\ntwo\n' },
      head: { 'src/moved.ts': 'one\n2\n' },
      renames: { 'src/old.ts': 'src/moved.ts' },
      symbols: { 'src/moved.ts#two': ['head src/moved.ts'] },
    });

    expect(sources.map(({ base, head }) => [base?.filePath, head?.filePath])).toEqual([
      ['src/old.ts', 'src/moved.ts'],
    ]);
  });

  it('gives a new file no before, also when another file was renamed away from its path', async () => {
    const { sources } = await collect({
      base: { 'src/a.ts': 'one\n' },
      head: { 'src/a.ts': 'new\n', 'src/b.ts': 'one\n' },
      renames: { 'src/a.ts': 'src/b.ts' },
      symbols: { 'src/a.ts#a': ['head src/a.ts'], 'src/b.ts#b': ['base src/a.ts'] },
    });

    expect(sources).toEqual([
      { repoId: 'repo', head: { filePath: 'src/a.ts', text: 'new\n' } },
      {
        repoId: 'repo',
        base: { filePath: 'src/a.ts', text: 'one\n' },
        head: { filePath: 'src/b.ts', text: 'one\n' },
      },
    ]);
  });

  it('gives a deleted and an added file one side each when only the case of their names differs', async () => {
    const { sources } = await collect({
      base: { 'src/A.ts': 'before\n' },
      head: { 'src/a.ts': 'after\n' },
      symbols: { 'src/A.ts#a': ['base src/A.ts'], 'src/a.ts#a': ['head src/a.ts'] },
    });

    expect(sources).toEqual([
      { repoId: 'repo', base: { filePath: 'src/A.ts', text: 'before\n' } },
      { repoId: 'repo', head: { filePath: 'src/a.ts', text: 'after\n' } },
    ]);
  });

  it('gives both sides of a path that was deleted and added in one change', async () => {
    const [before, after] = [{ 'src/a.ts': 'before\n' }, { 'src/a.ts': 'after\n' }];
    const { sources } = await collect({
      base: before,
      head: after,
      extraFiles: [
        ...changedFiles({ base: before, head: {} }),
        ...changedFiles({ base: {}, head: after }),
      ],
      symbols: { 'src/a.ts#a': ['base src/a.ts', 'head src/a.ts'] },
    });

    expect(sources).toEqual([
      {
        repoId: 'repo',
        base: { filePath: 'src/a.ts', text: 'before\n' },
        head: { filePath: 'src/a.ts', text: 'after\n' },
      },
    ]);
  });

  it('lists the file of a symbol with no known line, unless there is no such file', async () => {
    const types = { 'src/types.js': '/** @typedef {string} Id */\n' };
    const { sources } = await collect({
      base: types,
      head: types,
      symbols: { 'src/types.js#<module>': [], 'src/not-there.html#<template>': [] },
    });

    expect(sources).toEqual([
      {
        repoId: 'repo',
        base: { filePath: 'src/types.js', text: types['src/types.js'] },
        head: { filePath: 'src/types.js', text: types['src/types.js'] },
      },
    ]);
  });

  it('fails when a file with a symbol’s lines is not there', async () => {
    await expect(
      collect({
        base: {},
        head: { 'src/a.ts': 'a\n' },
        extraFiles: [hunkless('src/a.ts')],
        symbols: { 'src/a.ts#a': ['base src/a.ts', 'head src/a.ts'] },
      }),
    ).rejects.toThrow('collectCode: src/a.ts has code on base but no file (pipeline bug)');
  });

  it('gives the text without a byte-order mark, and otherwise as it is committed', async () => {
    const texts = {
      'src/crlf.ts': 'a\r\nb\r\n',
      'src/lone-return.ts': 'a\rb\n',
      'src/mark.ts': '\uFEFFa\n',
      'src/no-newline.ts': 'a',
      'src/wide.ts': 'é𝒳\uFFFD\n',
    };
    const symbols = Object.fromEntries(
      Object.keys(texts).map((path) => [`${path}#a`, [`head ${path}`]]),
    );
    const { sources } = await collect({ base: {}, head: texts, symbols });

    expect(sources.map(({ head }) => head)).toEqual([
      { filePath: 'src/crlf.ts', text: 'a\r\nb\r\n' },
      { filePath: 'src/lone-return.ts', text: 'a\rb\n' },
      { filePath: 'src/mark.ts', text: 'a\n' },
      { filePath: 'src/no-newline.ts', text: 'a' },
      { filePath: 'src/wide.ts', text: 'é𝒳\uFFFD\n' },
    ]);
  });

  it('leaves out a side that is binary, too large or not UTF-8, with the reason, and keeps the other', async () => {
    const big = 'a'.repeat(MAX_CONTENT_BYTES + 1);
    const paths = ['src/a-binary.ts', 'src/b-large.ts', 'src/c-latin.ts', 'src/d-both.ts'];
    const { sources } = await collect({
      base: Object.fromEntries(paths.map((path) => [path, 'fine\n'])),
      head: {
        'src/a-binary.ts': BINARY,
        'src/b-large.ts': big,
        'src/c-latin.ts': LATIN_1,
        'src/d-both.ts': `\u0000${big}`,
      },
      symbols: Object.fromEntries(
        paths.map((path) => [`${path}#a`, [`base ${path}`, `head ${path}`]]),
      ),
    });

    expect(sources.map(({ base }) => base)).toEqual(
      paths.map((filePath) => ({ filePath, text: 'fine\n' })),
    );
    expect(sources.map(({ head }) => head)).toEqual([
      { filePath: 'src/a-binary.ts', leftOut: LeftOutReason.binary },
      { filePath: 'src/b-large.ts', leftOut: LeftOutReason.tooLarge },
      { filePath: 'src/c-latin.ts', leftOut: LeftOutReason.notUtf8 },
      { filePath: 'src/d-both.ts', leftOut: LeftOutReason.binary },
    ]);
  });

  it('gives too large as the reason, not UTF-8 or not, in both lists', async () => {
    const large = Buffer.alloc(MAX_CONTENT_BYTES + 1, 0xe9);
    const { sources, setAside } = await collect({
      head: { 'src/large.txt': large },
      symbols: { 'src/large.txt#a': ['head src/large.txt'] },
    });

    expect(sources).toEqual([
      { repoId: 'repo', head: { filePath: 'src/large.txt', leftOut: LeftOutReason.tooLarge } },
    ]);
    expect(setAside).toEqual([
      {
        repoId: 'repo',
        filePath: 'src/large.txt',
        status: FileDiffStatus.added,
        leftOut: LeftOutReason.tooLarge,
      },
    ]);
  });

  it('keeps a file of exactly the size limit, counted in bytes', async () => {
    const atLimit = 'é'.repeat(MAX_CONTENT_BYTES / 2);
    const { sources } = await collect({
      head: { 'src/at.ts': atLimit, 'src/over.ts': `${atLimit}a` },
      symbols: { 'src/at.ts#a': ['head src/at.ts'], 'src/over.ts#a': ['head src/over.ts'] },
    });

    expect(sources.map(({ head }) => head)).toEqual([
      { filePath: 'src/at.ts', text: atLimit },
      { filePath: 'src/over.ts', leftOut: LeftOutReason.tooLarge },
    ]);
  });

  it('looks for a NUL in the first 8,000 bytes only', async () => {
    const [within, after] = ['a'.repeat(7_999), 'a'.repeat(8_000)].map((text) => `${text}\u0000`);
    const { sources } = await collect({
      head: { 'src/after.ts': after ?? '', 'src/within.ts': within ?? '' },
      symbols: {
        'src/after.ts#a': ['head src/after.ts'],
        'src/within.ts#a': ['head src/within.ts'],
      },
    });

    expect(sources.map(({ head }) => head)).toEqual([
      { filePath: 'src/after.ts', text: after },
      { filePath: 'src/within.ts', leftOut: LeftOutReason.binary },
    ]);
  });
});

describe('collectCode: a source over the size limit', () => {
  it('is binary when a NUL is in its first 8,000 bytes, and too large otherwise', async () => {
    const [within, after] = [7_999, 8_000].map(
      (count) => `${'a'.repeat(count)}\u0000${'a'.repeat(MAX_CONTENT_BYTES)}`,
    );
    const { sources } = await collect({
      head: { 'src/after.ts': after ?? '', 'src/within.ts': within ?? '' },
      symbols: {
        'src/after.ts#a': ['head src/after.ts'],
        'src/within.ts#a': ['head src/within.ts'],
      },
    });

    expect(sources.map(({ head }) => head)).toEqual([
      { filePath: 'src/after.ts', leftOut: LeftOutReason.tooLarge },
      { filePath: 'src/within.ts', leftOut: LeftOutReason.binary },
    ]);
  });
});

describe('collectCode: set-aside files', () => {
  it('holds the changed lines of the files the Walkthrough only names, and of no others', async () => {
    const setAside = [
      'jest.config.js',
      'package-lock.json',
      'src/a.test.ts',
      'src/api.generated.ts',
    ];
    const shown = ['src/imports.ts', 'src/shown.ts'];
    const contents = (text: string): Contents =>
      Object.fromEntries([...setAside, ...shown].map((path) => [path, `${text}\n`]));
    const change: Change = { base: contents('before'), head: contents('after') };
    const files = changedFiles({
      base: asText(change.base ?? {}),
      head: asText(change.head ?? {}),
    });
    const hunksOf = (path: string): DiffHunk[] =>
      files.find((file) => file.newPath === path)?.hunks ?? [];

    const collected = await collect({
      ...change,
      inStories: ['src/shown.ts'],
      mechanicalChanges: [
        { repoId: 'repo', filePath: 'jest.config.js', reason: MechanicalReason.config },
        { repoId: 'repo', filePath: 'package-lock.json', reason: MechanicalReason.lockfile },
        { repoId: 'repo', filePath: 'src/api.generated.ts', reason: MechanicalReason.generated },
        {
          repoId: 'repo',
          filePath: 'src/imports.ts',
          reason: MechanicalReason.outsideDeclarations,
          hunks: hunksOf('src/imports.ts'),
        },
      ],
    });

    expect(collected.setAside).toEqual(
      setAside.map((filePath) => ({
        repoId: 'repo',
        filePath,
        status: FileDiffStatus.modified,
        hunks: hunksOf(filePath),
      })),
    );
    expect(changedLines(collected.setAside[0])).toEqual(['-before', '+after']);
  });

  it('holds a template that changed while its class was only moved, or is in a test file', async () => {
    const { setAside } = await collect({
      base: {
        'src/card.html': '<p>1</p>\n',
        'src/old/panel.ts': 'panel\n',
        'src/panel.html': '<b>1</b>\n',
      },
      head: {
        'src/card.html': '<p>2</p>\n',
        'src/new/panel.ts': 'panel\n',
        'src/panel.html': '<b>2</b>\n',
      },
      renames: { 'src/old/panel.ts': 'src/new/panel.ts' },
      mechanicalChanges: [
        {
          repoId: 'repo',
          filePath: 'src/new/panel.ts',
          oldFilePath: 'src/old/panel.ts',
          reason: MechanicalReason.renameOrMove,
        },
      ],
    });

    expect(pathsOf(setAside)).toEqual(['src/card.html', 'src/new/panel.ts', 'src/panel.html']);
    expect(changedLines(setAside[0])).toEqual(['-<p>1</p>', '+<p>2</p>']);
    expect(changedLines(setAside[2])).toEqual(['-<b>1</b>', '+<b>2</b>']);
  });

  const dropped: { why: string; oldPath: string; newPath: string }[] = [
    { why: 'was only moved', oldPath: 'src/old/card.ts', newPath: 'src/new/card.ts' },
    { why: 'is in a test file', oldPath: 'src/a/card.spec.ts', newPath: 'src/a/card.spec.ts' },
  ];

  it.each(dropped)(
    'holds a template that mapping and bucketing drop because its class $why',
    async ({ oldPath, newPath }) => {
      const card = `import { Component } from '@angular/core';\n\n@Component({ templateUrl: '../card.html' })\nexport class Card {}\n`;
      const sides = {
        base: { 'src/card.html': '<p>1</p>\n', [oldPath]: card },
        head: { 'src/card.html': '<p>2</p>\n', [newPath]: card },
        renames: oldPath === newPath ? {} : { [oldPath]: newPath },
      };
      const { projects, files } = inMemoryChange(sides);
      const mapped = await mapHunksToSymbols({ projects, files });
      const { storyChanges, mechanicalChanges } = bucketMechanical({
        ...mapped,
        repoId: 'repo',
        projects,
        files,
      });
      const { setAside } = await collect({ ...sides, mechanicalChanges });

      expect(mapped.changes.map(({ symbol }) => symbol.qualifiedName)).toEqual(['Card.<template>']);
      expect(storyChanges).toEqual([]);
      expect(mechanicalChanges.map(({ filePath }) => filePath)).not.toContain('src/card.html');
      expect(changedLines(setAside.find(({ filePath }) => filePath === 'src/card.html'))).toEqual([
        '-<p>1</p>',
        '+<p>2</p>',
      ]);
    },
  );

  it('holds the whole diff of a file whose lines are only partly in the Walkthrough', async () => {
    const rows = Array.from({ length: 20 }, (_, index) => `row ${String(index)}`);
    const base = { 'src/a.css': `${rows.join('\n')}\n` };
    const head = {
      'src/a.css': `${rows.map((row, index) => (index % 19 === 0 ? `${row}!` : row)).join('\n')}\n`,
    };
    const [first, second] = changedFiles({ base, head })[0]?.hunks ?? [];
    const entry = {
      repoId: 'repo',
      filePath: 'src/a.css',
      reason: MechanicalReason.notInProject,
    };
    const some = await collect({
      base,
      head,
      mechanicalChanges: [{ ...entry, hunks: first === undefined ? [] : [first] }],
    });
    const all = await collect({
      base,
      head,
      mechanicalChanges: [{ ...entry, hunks: [first, second].flatMap((hunk) => hunk ?? []) }],
    });

    expect(some.setAside.map(changedLines)).toEqual([['-row 0', '+row 0!', '-row 19', '+row 19!']]);
    expect(all.setAside).toEqual([]);
  });

  it('lists a file that was only renamed with both paths and no lines, whatever it holds', async () => {
    const { setAside } = await collect({
      base: { 'src/old.ts': 'same\n', 'src/logo.dat': LATIN_1 },
      head: { 'src/new.ts': 'same\n', 'src/mark.dat': LATIN_1 },
      renames: { 'src/old.ts': 'src/new.ts', 'src/logo.dat': 'src/mark.dat' },
    });

    expect(setAside).toEqual([
      {
        repoId: 'repo',
        filePath: 'src/mark.dat',
        oldFilePath: 'src/logo.dat',
        status: FileDiffStatus.renamed,
        hunks: [],
      },
      {
        repoId: 'repo',
        filePath: 'src/new.ts',
        oldFilePath: 'src/old.ts',
        status: FileDiffStatus.renamed,
        hunks: [],
      },
    ]);
  });

  it('lists a file with no changed lines only when no entry with lines stands for it', async () => {
    const { setAside } = await collect({
      extraFiles: [hunkless('src/empty.ts'), hunkless('yarn.lock')],
      mechanicalChanges: [
        {
          repoId: 'repo',
          filePath: 'src/empty.ts',
          reason: MechanicalReason.outsideDeclarations,
          hunks: [],
        },
        { repoId: 'repo', filePath: 'yarn.lock', reason: MechanicalReason.lockfile },
      ],
    });

    expect(setAside).toEqual([
      { repoId: 'repo', filePath: 'yarn.lock', status: FileDiffStatus.modified, hunks: [] },
    ]);
  });

  it('leaves out a file that is binary, not UTF-8 on either side, or has too many changed lines', async () => {
    const { setAside } = await collect({
      base: { 'src/after.txt': 'fine\n', 'src/before.txt': LATIN_1, 'src/fine.txt': 'a\n' },
      head: {
        'src/after.txt': LATIN_1,
        'src/before.txt': 'fine\n',
        'src/fine.txt': 'b\n',
        'src/new.txt': LATIN_1,
        'yarn.lock': `${'é'.repeat(MAX_CONTENT_BYTES / 2)}\n`,
      },
      extraFiles: [hunkless('src/logo.png', { binary: true })],
      mechanicalChanges: [
        {
          repoId: 'repo',
          filePath: 'src/logo.png',
          reason: MechanicalReason.notInProject,
          hunks: [],
        },
      ],
    });

    expect(
      setAside.map((file) => [file.filePath, 'leftOut' in file ? file.leftOut : 'kept']),
    ).toEqual([
      ['src/after.txt', LeftOutReason.notUtf8],
      ['src/before.txt', LeftOutReason.notUtf8],
      ['src/fine.txt', 'kept'],
      ['src/logo.png', LeftOutReason.binary],
      ['src/new.txt', LeftOutReason.notUtf8],
      ['yarn.lock', LeftOutReason.tooLarge],
    ]);
    expect(setAside[0]).toEqual({
      repoId: 'repo',
      filePath: 'src/after.txt',
      status: FileDiffStatus.modified,
      leftOut: LeftOutReason.notUtf8,
    });
  });

  it('keeps a diff of exactly the size limit, counted in bytes with its line ends', async () => {
    const half = 'x'.repeat(MAX_CONTENT_BYTES / 2 - 2);
    const { setAside } = await collect({
      head: { 'at.lock': `${half}\n${half}x\n`, 'over.lock': `${half}\n${half}xx\n` },
    });

    expect(setAside.map((file) => 'leftOut' in file && file.leftOut)).toEqual([
      false,
      LeftOutReason.tooLarge,
    ]);
  });

  it('keeps a small change in a file over the size limit', async () => {
    const rest = 'some-package@1.0.0\n'.repeat(80_000);
    const { setAside } = await collect({
      base: { 'yarn.lock': `first@1.0.0\n${rest}` },
      head: { 'yarn.lock': `first@2.0.0\n${rest}` },
      mechanicalChanges: [
        { repoId: 'repo', filePath: 'yarn.lock', reason: MechanicalReason.lockfile },
      ],
    });

    expect(rest.length).toBeGreaterThan(MAX_CONTENT_BYTES);
    expect(setAside.map(changedLines)).toEqual([['-first@1.0.0', '+first@2.0.0']]);
  });

  it('keeps the lines of a path that is a folder or missing in the checkout', async () => {
    const [submodule] = changedFiles({
      base: { 'vendor/lib': 'Subproject commit 1\n' },
      head: { 'vendor/lib': 'Subproject commit 2\n' },
    });
    const { setAside } = await collect({
      head: { 'vendor/lib/readme.md': 'a folder on head, nothing on base\n' },
      extraFiles: submodule === undefined ? [] : [submodule],
      mechanicalChanges: [
        { repoId: 'repo', filePath: 'vendor/lib', reason: MechanicalReason.generated },
        {
          repoId: 'repo',
          filePath: 'vendor/lib/readme.md',
          reason: MechanicalReason.generated,
        },
      ],
    });

    expect(changedLines(setAside.find((file) => file.filePath === 'vendor/lib'))).toEqual([
      '-Subproject commit 1',
      '+Subproject commit 2',
    ]);
  });
});

describe('collectCode: on every run and machine', () => {
  it('sorts sources by repository first, and set-aside files by their new path', async () => {
    const text = { 'src/a.ts': 'a\n', 'src/z.ts': 'z\n' };
    const options = optionsFor({
      base: { ...text, 'z.lock': '1\n', 'b.lock': '1\n' },
      head: { ...text, 'a.lock': '1\n2\n', 'b.lock': '2\n' },
      renames: { 'z.lock': 'a.lock' },
      symbols: { 'src/a.ts#a': ['head src/a.ts'], 'src/z.ts#z': ['head src/z.ts'] },
    });
    const inRepo = (path: string): string => (path === 'src/a.ts' ? 'two' : 'one');
    const { sources, setAside } = await collectCode({
      ...options,
      walkthrough: {
        ...options.walkthrough,
        symbolRanges: options.walkthrough.symbolRanges.map(({ symbol, ranges }) => ({
          symbol: { ...symbol, repoId: inRepo(symbol.filePath) },
          ranges,
        })),
      },
    });

    expect(sources.map(({ repoId, head }) => [repoId, head?.filePath])).toEqual([
      ['one', 'src/z.ts'],
      ['two', 'src/a.ts'],
    ]);
    expect(pathsOf(setAside)).toEqual(['a.lock', 'b.lock']);
  });

  it('sorts sources by head-side path, and set-aside files by path and status', async () => {
    const texts = (paths: readonly string[], text: string): Record<string, string> =>
      Object.fromEntries(paths.map((path) => [path, `${text}\n`]));
    const moved = { 'src/z.ts': 'src/B.ts' };
    const [gone] = changedFiles({ base: texts(['c.lock'], 'old'), head: {} });
    const [added] = changedFiles({ base: {}, head: texts(['c.lock'], 'new') });
    const options = optionsFor({
      base: texts(['src/a.ts', 'src/z.ts', 'src/é.ts', 'a.lock', 'b.lock', 'c.lock'], '1'),
      head: texts(['src/a.ts', 'src/B.ts', 'src/é.ts', 'a.lock', 'b.lock', 'c.lock'], '2'),
      renames: moved,
      extraFiles: [added, gone].flatMap((file) => file ?? []),
      inStories: ['src/a.ts', 'src/B.ts', 'src/é.ts'],
      symbols: {
        'src/é.ts#a': ['base src/é.ts', 'head src/é.ts'],
        'src/a.ts#a': ['base src/a.ts', 'head src/a.ts'],
        'src/B.ts#a': ['base src/z.ts', 'head src/B.ts'],
      },
    });
    const { sources, setAside } = await collectCode(options);

    expect(sources.map(({ head }) => head?.filePath)).toEqual(['src/B.ts', 'src/a.ts', 'src/é.ts']);
    expect(setAside.map((file) => `${file.filePath} ${file.status}`)).toEqual([
      'a.lock modified',
      'b.lock modified',
      'c.lock deleted',
      'c.lock added',
    ]);

    const shuffled = await collectCode({
      ...options,
      files: [...options.files].reverse(),
      walkthrough: {
        ...options.walkthrough,
        symbolRanges: [...options.walkthrough.symbolRanges].reverse().map((entry) => ({
          ...entry,
          ranges: [...entry.ranges].reverse(),
        })),
      },
    });
    const again = JSON.stringify(await collectCode(options));

    expect(JSON.stringify(shuffled)).toBe(JSON.stringify({ sources, setAside }));
    expect(again).toBe(JSON.stringify({ sources, setAside }));
    expect(again).not.toContain('diffthread-collect-code-');
  });

  it('fails with the file and its side, not the folder it is checked out in, when a file can’t be read', async () => {
    const path = 'src/a\u0000.ts';
    const unreadable = (status: FileDiffStatus): FileDiff => ({
      ...hunkless(path, { status }),
      hunks: changedFiles({ base: {}, head: { [path]: 'a\n' } }).flatMap((file) => file.hunks),
    });
    const source: Change = {
      extraFiles: [unreadable(FileDiffStatus.deleted)],
      symbols: { [`${path}#a`]: [`base ${path}`] },
      inStories: [path],
    };
    const setAside: Change = { extraFiles: [unreadable(FileDiffStatus.added)] };
    const failure = (side: Side): Error =>
      new Error(`${path} could not be read in ${side} (ERR_INVALID_ARG_VALUE)`);

    await expect(collect(source)).rejects.toThrow(failure(Side.base));
    await expect(collect(setAside)).rejects.toThrow(failure(Side.head));
  });

  it('stops between files when aborted', async () => {
    const controller = new AbortController();
    const options = optionsFor({
      head: { 'src/a.ts': 'a\n', 'src/b.ts': 'b\n' },
      symbols: { 'src/a.ts#a': ['head src/a.ts'], 'src/b.ts#b': ['head src/b.ts'] },
      inStories: ['src/a.ts', 'src/b.ts'],
    });
    const run = collectCode({ ...options, signal: controller.signal });

    controller.abort(new Error('stopped'));

    await expect(run).rejects.toThrow('stopped');
  });

  it('stops between set-aside files when aborted', async () => {
    const controller = new AbortController();
    const options = optionsFor({ head: { 'a.lock': 'a\n', 'b.lock': 'b\n' } });
    const run = collectCode({ ...options, signal: controller.signal });

    controller.abort(new Error('stopped'));

    await expect(run).rejects.toThrow('stopped');
  });

  const lastFiles: { last: string; change: Change }[] = [
    {
      last: 'source',
      change: { symbols: { 'a.txt#a': ['head a.txt'] }, inStories: ['a.txt'] },
    },
    { last: 'set-aside file', change: {} },
  ];

  it.each(lastFiles)('stops when aborted while the last $last is read', async ({ change }) => {
    const controller = new AbortController();
    const options = optionsFor({ head: { 'a.txt': 'a\n' }, ...change });
    const run = collectCode({ ...options, signal: controller.signal });

    controller.abort(new Error('stopped'));

    await expect(run).rejects.toThrow('stopped');
  });
});
