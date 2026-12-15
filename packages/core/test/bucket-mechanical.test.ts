import { describe, expect, it } from 'vitest';
import {
  bucketMechanical,
  mapHunksToSymbols,
  type BucketMechanicalOptions,
  type BucketMechanicalResult,
} from '../src/pipeline/index.js';
import {
  FileDiffStatus,
  type DiffHunk,
  type FileDiff,
  type MechanicalChange,
} from '../src/types/index.js';
import { changedLineNumbers } from '../src/pipeline/hunk-slices.js';
import { describeMechanical, describeTest } from './helpers/describe-buckets.js';
import { inMemoryChange, type InMemoryChange } from './helpers/in-memory-change.js';

interface Summary {
  stories: string[];
  mechanical: string[];
  tests: string[];
}

function summarize(result: BucketMechanicalResult): Summary {
  return {
    stories: result.storyChanges.map(
      (change) => `${change.symbol.filePath}#${change.symbol.qualifiedName}`,
    ),
    mechanical: result.mechanicalChanges.map(describeMechanical),
    tests: result.testChanges.map(describeTest),
  };
}

async function optionsFor(
  change: InMemoryChange,
  extraFiles: readonly FileDiff[] = [],
): Promise<BucketMechanicalOptions> {
  const { projects, files: mapped } = inMemoryChange(change);
  const files = [...mapped, ...extraFiles];
  const result = await mapHunksToSymbols({ projects, files });

  return {
    repoId: 'repo',
    files,
    projects,
    changes: result.changes,
    formattingOnly: result.formattingOnly,
    unattributedHunks: result.unattributedHunks,
  };
}

async function bucket(change: InMemoryChange, extraFiles?: readonly FileDiff[]): Promise<Summary> {
  return summarize(bucketMechanical(await optionsFor(change, extraFiles)));
}

function hunkless(
  file: Pick<FileDiff, 'oldPath' | 'newPath' | 'status'> & { binary?: boolean },
): FileDiff {
  return { repoId: 'repo', binary: false, ...file, hunks: [] };
}

const MATH_BASE = `export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function average(values: number[]): number {
  return sum(values) / values.length;
}
`;

const MATH_HEAD = `export function sum(values: number[]): number {
    return values.reduce(
        (total, value) => total + value,
        0
    );
}

export function average(values: number[]): number {
  return values.length === 0 ? 0 : sum(values) / values.length;
}
`;

const CART_BASE = `export function total(items: number[]): number {
  return items.length;
}

export class Cart {
  add(item: number): number {
    return item;
  }
}
`;

const CART_HEAD = `export function total(items: number[]): number {
  return items.length * 2;
}

export class Cart {
  add(item: number): number {
    return item + 1;
  }
}
`;

describe('bucketMechanical', () => {
  it('lists lockfiles, generated files, pure renames and config once each, and none in a story', async () => {
    expect(
      await bucket({
        base: {
          'package-lock.json': '{ "lockfileVersion": 2 }\n',
          'package.json': '{ "name": "a" }\n',
          'src/api.generated.ts': 'export function api(): number {\n  return 1;\n}\n',
          'src/old.ts': 'export const kept = 1;\n',
          'src/app.ts': 'export function app(): number {\n  return 1;\n}\n',
        },
        head: {
          'package-lock.json': '{ "lockfileVersion": 3 }\n',
          'package.json': '{ "name": "b" }\n',
          'src/api.generated.ts': 'export function api(): number {\n  return 2;\n}\n',
          'src/new.ts': 'export const kept = 1;\n',
          'src/app.ts': 'export function app(): number {\n  return 2;\n}\n',
        },
        renames: { 'src/old.ts': 'src/new.ts' },
      }),
    ).toEqual({
      stories: ['src/app.ts#app'],
      mechanical: [
        'package-lock.json lockfile',
        'package.json config',
        'src/api.generated.ts generated',
        'src/new.ts rename-or-move from src/old.ts',
      ],
      tests: [],
    });
  });

  it('lists a formatting-only symbol’s file and keeps the real change beside it in the stories', async () => {
    expect(
      await bucket({ base: { 'src/math.ts': MATH_BASE }, head: { 'src/math.ts': MATH_HEAD } }),
    ).toEqual({
      stories: ['src/math.ts#average'],
      mechanical: ['src/math.ts formatting-only [-1,3 +1,6]'],
      tests: [],
    });
  });

  it('attaches a changed test to each changed symbol it imports, members included, and keeps it out of the stories', async () => {
    expect(
      await bucket({
        base: {
          'src/cart.ts': CART_BASE,
          'src/cart.test.ts':
            "import { total, Cart } from './cart';\n\nexport const a = total([1]);\n",
          'test/outside.spec.ts':
            "import { total } from '../src/cart';\n\nexport const b = total([1]);\n",
        },
        head: {
          'src/cart.ts': CART_HEAD,
          'src/cart.test.ts':
            "import { total, Cart } from './cart';\n\nexport const a = total([2]);\n",
          'test/outside.spec.ts':
            "import { total } from '../src/cart';\n\nexport const b = total([2]);\n",
        },
        outsideProject: ['test/outside.spec.ts'],
      }),
    ).toEqual({
      stories: ['src/cart.ts#Cart.add', 'src/cart.ts#total'],
      mechanical: [],
      tests: [
        'src/cart.test.ts -> src/cart.ts#Cart.add',
        'src/cart.test.ts -> src/cart.ts#total',
        'test/outside.spec.ts -> src/cart.ts#total',
      ],
    });
  });

  it('lists a changed test that imports no changed symbol once, unattached', async () => {
    expect(
      await bucket({
        base: {
          'src/format.ts': 'export function format(): string {\n  return "a";\n}\n',
          'src/format.test.ts':
            "import { format } from './format';\n\nexport const a = format();\n",
        },
        head: {
          'src/format.ts': 'export function format(): string {\n  return "a";\n}\n',
          'src/format.test.ts':
            "import { format } from './format';\n\nexport const b = format();\n",
        },
      }),
    ).toEqual({ stories: [], mechanical: [], tests: ['src/format.test.ts unattached'] });
  });

  it('warns once for each import of a changed test that does not resolve, not for a declared module', async () => {
    const test = (name: string): string =>
      `import { readFileSync } from 'node:fs';\nimport { format } from './format';\nimport { cart } from '@app/cart';\nimport * as missing from './missing';\n\nexport const ${name} = format();\n`;
    const options = await optionsFor({
      base: {
        'src/node.d.ts':
          "declare module 'node:fs' {\n  export function readFileSync(): string;\n}\n",
        'src/format.ts': 'export function format(): string {\n  return "a";\n}\n',
        'src/format.test.ts': test('a'),
      },
      head: {
        'src/node.d.ts':
          "declare module 'node:fs' {\n  export function readFileSync(): string;\n}\n",
        'src/format.ts': 'export function format(): string {\n  return "a";\n}\n',
        'src/format.test.ts': test('b'),
      },
    });

    expect(bucketMechanical(options).warnings).toEqual([
      'test `src/format.test.ts`: import `./missing` did not resolve, so it may be linked to fewer changes',
      'test `src/format.test.ts`: import `@app/cart` did not resolve, so it may be linked to fewer changes',
    ]);
  });

  it('lists files outside the program as not-in-project, never dropping one', async () => {
    expect(
      await bucket(
        {
          base: {
            'README.md': '# A\n',
            'src/assets/i18n/en.json': '{ "hello": "Hello" }\n',
            'index.html': '<p>a</p>\n',
            'scripts/tool.ts': 'export const tool = 1;\n',
          },
          head: {
            'README.md': '# B\n',
            'src/assets/i18n/en.json': '{ "hello": "Hi" }\n',
            'index.html': '<p>b</p>\n',
            'scripts/tool.ts': 'export const tool = 2;\n',
          },
          outsideProject: ['scripts/tool.ts'],
        },
        [
          hunkless({
            oldPath: 'logo.png',
            newPath: 'logo.png',
            status: FileDiffStatus.modified,
            binary: true,
          }),
        ],
      ),
    ).toEqual({
      stories: [],
      mechanical: [
        'README.md not-in-project [-1,1 +1,1]',
        'index.html not-in-project [-1,1 +1,1]',
        'logo.png not-in-project []',
        'scripts/tool.ts not-in-project [-1,1 +1,1]',
        'src/assets/i18n/en.json not-in-project [-1,1 +1,1]',
      ],
      tests: [],
    });
  });

  it('lists import, re-export, triple-slash and stray-comment edits as outside-declarations', async () => {
    const wiring = (version: string): string =>
      `/// <reference path="./types-${version}.d.ts" />\nimport { a${version} } from './a';\nexport { b${version} } from './b';\n\nexport function keep(): number {\n  return 1;\n}\n\n// wiring ${version}\n`;

    expect(
      await bucket({
        base: { 'src/wiring.ts': wiring('1') },
        head: { 'src/wiring.ts': wiring('2') },
      }),
    ).toEqual({
      stories: [],
      mechanical: ['src/wiring.ts outside-declarations [-1,9 +1,9]'],
      tests: [],
    });
  });

  it('lists an empty added project file as outside-declarations', async () => {
    expect(
      await bucket({ base: {}, head: { 'src/empty.ts': '' } }, [
        hunkless({
          oldPath: 'src/empty.ts',
          newPath: 'src/empty.ts',
          status: FileDiffStatus.added,
        }),
        hunkless({
          oldPath: 'docs/empty.md',
          newPath: 'docs/empty.md',
          status: FileDiffStatus.added,
        }),
      ]),
    ).toEqual({
      stories: [],
      mechanical: ['docs/empty.md not-in-project []', 'src/empty.ts outside-declarations []'],
      tests: [],
    });
  });

  it('sorts by path before reason, even when a path holds a character below a line break', async () => {
    const added = (path: string): FileDiff =>
      hunkless({ oldPath: path, newPath: path, status: FileDiffStatus.added });

    expect(
      (await bucket({ base: {}, head: {} }, [added('docs/a\tb'), added('docs/a')])).mechanical,
    ).toEqual(['docs/a not-in-project []', 'docs/a\tb not-in-project []']);
  });

  it('lists an empty added non-script file the program includes as not-in-project', async () => {
    const options = await optionsFor({ base: {}, head: {} }, [
      hunkless({
        oldPath: 'src/data.json',
        newPath: 'src/data.json',
        status: FileDiffStatus.added,
      }),
    ]);

    options.projects.head.projectFiles.push('src/data.json');

    expect(summarize(bucketMechanical(options))).toEqual({
      stories: [],
      mechanical: ['src/data.json not-in-project []'],
      tests: [],
    });
  });

  it('throws when the mapper output drops a changed line or places one twice', async () => {
    const options = await optionsFor({
      base: { 'src/math.ts': MATH_BASE, 'README.md': '# A\n' },
      head: { 'src/math.ts': MATH_HEAD, 'README.md': '# B\n' },
    });
    const [unattributed] = options.unattributedHunks;

    expect(() => bucketMechanical({ ...options, changes: [] })).toThrow(
      /^bucketMechanical: src\/math\.ts:/,
    );
    expect(() =>
      bucketMechanical({
        ...options,
        unattributedHunks: unattributed === undefined ? [] : [unattributed, unattributed],
      }),
    ).toThrow(/^bucketMechanical: README\.md:/);
  });

  it('gives a file matching several buckets the single reason precedence gives it', async () => {
    expect(
      await bucket(
        {
          base: {
            'src/moved.test.ts': 'export const a = 1;\n',
            'src/__tests__/api.generated.ts': 'export const g = 1;\n',
          },
          head: {
            'src/renamed.test.ts': 'export const a = 1;\n',
            'src/__tests__/api.generated.ts': 'export const g = 2;\n',
          },
          renames: { 'src/moved.test.ts': 'src/renamed.test.ts' },
        },
        [
          hunkless({
            oldPath: 'img/a.png',
            newPath: 'img/b.png',
            status: FileDiffStatus.renamed,
            binary: true,
          }),
        ],
      ),
    ).toEqual({
      stories: [],
      mechanical: [
        'img/b.png not-in-project from img/a.png []',
        'src/__tests__/api.generated.ts generated',
        'src/renamed.test.ts rename-or-move from src/moved.test.ts',
      ],
      tests: [],
    });
  });

  it('keeps the old path of a moved file whose only edits are mechanical', async () => {
    expect(
      await bucket({
        base: {
          'src/legacy/util.ts': "import { a } from '../a';\n\nexport const b = a;\n",
          'src/a.ts': 'export const a = 1;\n',
        },
        head: {
          'src/util.ts': "import { a } from './a';\n\nexport const b = a;\n",
          'src/a.ts': 'export const a = 1;\n',
        },
        renames: { 'src/legacy/util.ts': 'src/util.ts' },
      }),
    ).toEqual({
      stories: [],
      mechanical: ['src/util.ts outside-declarations from src/legacy/util.ts [-1,3 +1,3]'],
      tests: [],
    });
  });

  it('gives byte-identical buckets for shuffled inputs', async () => {
    const options = await optionsFor({
      base: {
        'src/cart.ts': CART_BASE,
        'src/cart.test.ts':
          "import { total, Cart } from './cart';\n\nexport const a = total([1]);\n",
        'src/math.ts': MATH_BASE,
        'package.json': '{ "name": "a" }\n',
        'README.md': '# A\n',
      },
      head: {
        'src/cart.ts': CART_HEAD,
        'src/cart.test.ts':
          "import { total, Cart } from './cart';\n\nexport const a = total([2]);\n",
        'src/math.ts': MATH_HEAD,
        'package.json': '{ "name": "b" }\n',
        'README.md': '# B\n',
      },
    });
    const reversed = {
      ...options,
      files: [...options.files].reverse(),
      changes: [...options.changes].reverse(),
      formattingOnly: [...options.formattingOnly].reverse(),
      unattributedHunks: [...options.unattributedHunks].reverse(),
    };
    const buckets = (result: BucketMechanicalResult): string =>
      JSON.stringify([result.mechanicalChanges, result.testChanges]);

    expect(buckets(bucketMechanical(reversed))).toBe(buckets(bucketMechanical(options)));
    expect(bucketMechanical(options).testChanges.map(describeTest)).toEqual([
      'src/cart.test.ts -> src/cart.ts#Cart.add',
      'src/cart.test.ts -> src/cart.ts#total',
    ]);
  });
});

function changedLines(hunks: readonly DiffHunk[]): string[] {
  return hunks.flatMap((hunk) => {
    const { base, head } = changedLineNumbers(hunk);

    return [
      ...base.map((line) => `${hunk.filePath} base ${String(line)}`),
      ...head.map((line) => `${hunk.filePath} head ${String(line)}`),
    ];
  });
}

function entryFor(result: BucketMechanicalResult, path: string): MechanicalChange | undefined {
  return result.mechanicalChanges.find((entry) => entry.filePath === path);
}

const spread = (name: string, body: string): string =>
  `export function ${name}(values: number[]): number {\n${body}\n}\n`;

const SHAPES_BASE = `${spread('zeta', '  return values.length;')}${'\n'.repeat(12)}${spread('alpha', '  return values.length + 1;')}`;

const SHAPES_HEAD = `${spread('zeta', '    return values.length;')}${'\n'.repeat(12)}${spread('alpha', '    return values.length + 1;')}`;

const GONE_BASE = `import { a } from './a';\n\nexport function gone(): number {\n  return a;\n}\n\nexport { a } from './a';\n`;

const WIRING_BASE = `import { a } from './a';\n${'\nexport const keep = 1;\n'.repeat(6)}\nexport { a } from './a';\n`;

const WIRING_HEAD = `import { a, b } from './a';\n${'\nexport const keep = 1;\n'.repeat(6)}\nexport { a, b } from './a';\n`;

describe('bucketMechanical: the lines of entries that cover a file line by line', () => {
  it('gives an outside-declarations entry exactly its import lines, and the story the rest of the file', async () => {
    const result = bucketMechanical(
      await optionsFor({
        base: {
          'src/a.ts': 'export const a = 1;\nexport const b = 2;\n',
          'src/use.ts':
            "import { a } from './a';\n\nexport function use(): number {\n  return a;\n}\n",
        },
        head: {
          'src/a.ts': 'export const a = 1;\nexport const b = 2;\n',
          'src/use.ts':
            "import { a, b } from './a';\n\nexport function use(): number {\n  return a + b;\n}\n",
        },
      }),
    );

    expect(changedLines(entryFor(result, 'src/use.ts')?.hunks ?? [])).toEqual([
      'src/use.ts base 1',
      'src/use.ts head 1',
    ]);
    expect(changedLines(result.storyChanges.flatMap((change) => change.hunks))).toEqual([
      'src/use.ts base 4',
      'src/use.ts head 4',
    ]);
  });

  it('gives a formatting-only entry the slices of its formatting-only symbol', async () => {
    const options = await optionsFor({
      base: { 'src/math.ts': MATH_BASE },
      head: { 'src/math.ts': MATH_HEAD },
    });
    const result = bucketMechanical(options);

    expect(entryFor(result, 'src/math.ts')?.hunks).toEqual(
      options.formattingOnly.flatMap((change) => change.hunks),
    );
  });

  it('gives an empty list to a line-by-line entry with no hunks, and no list to a whole-file entry', async () => {
    const result = bucketMechanical(
      await optionsFor(
        {
          base: {
            'package-lock.json': '{ "lockfileVersion": 2 }\n',
            'package.json': '{ "name": "a" }\n',
            'src/api.generated.ts': 'export const api = 1;\n',
            'src/old.ts': 'export const kept = 1;\n',
            'README.md': '# A\n',
          },
          head: {
            'package-lock.json': '{ "lockfileVersion": 3 }\n',
            'package.json': '{ "name": "b" }\n',
            'src/api.generated.ts': 'export const api = 2;\n',
            'src/new.ts': 'export const kept = 1;\n',
            'README.md': '# B\n',
            'src/empty.ts': '',
          },
          renames: { 'src/old.ts': 'src/new.ts' },
        },
        [
          hunkless({
            oldPath: 'src/empty.ts',
            newPath: 'src/empty.ts',
            status: FileDiffStatus.added,
          }),
          hunkless({
            oldPath: 'logo.png',
            newPath: 'logo.png',
            status: FileDiffStatus.modified,
            binary: true,
          }),
        ],
      ),
    );

    expect(
      result.mechanicalChanges.map((entry) => [entry.filePath, entry.reason, entry.hunks?.length]),
    ).toEqual([
      ['README.md', 'not-in-project', 1],
      ['logo.png', 'not-in-project', 0],
      ['package-lock.json', 'lockfile', undefined],
      ['package.json', 'config', undefined],
      ['src/api.generated.ts', 'generated', undefined],
      ['src/empty.ts', 'outside-declarations', 0],
      ['src/new.ts', 'rename-or-move', undefined],
    ]);
    expect(
      result.mechanicalChanges
        .filter((entry) => entry.hunks === undefined)
        .map((entry) => 'hunks' in entry),
    ).toEqual([false, false, false, false]);
  });

  it('keeps the slices of a formatting-only symbol out of a whole-file entry its file rule claims', async () => {
    const result = bucketMechanical(
      await optionsFor({
        base: { 'src/math.generated.ts': MATH_BASE },
        head: { 'src/math.generated.ts': MATH_HEAD },
      }),
    );

    expect(result.mechanicalChanges).toEqual([
      { repoId: 'repo', filePath: 'src/math.generated.ts', reason: 'generated' },
    ]);
  });

  it('puts the lines of a file only head’s program holds in a story on head and in not-in-project on base', async () => {
    const change = {
      base: { 'src/value.ts': 'export const value = 1;\n' },
      head: { 'src/value.ts': 'export const value = 2;\n' },
    };
    const { projects, files } = inMemoryChange(change);

    projects.base.projectFiles.splice(projects.base.projectFiles.indexOf('src/value.ts'), 1);

    const mapped = await mapHunksToSymbols({ projects, files });
    const result = bucketMechanical({
      repoId: 'repo',
      files,
      projects,
      changes: mapped.changes,
      formattingOnly: mapped.formattingOnly,
      unattributedHunks: mapped.unattributedHunks,
    });

    expect(changedLines(entryFor(result, 'src/value.ts')?.hunks ?? [])).toEqual([
      'src/value.ts base 1',
    ]);
    expect(entryFor(result, 'src/value.ts')?.reason).toBe('not-in-project');
    expect(changedLines(result.storyChanges.flatMap((entry) => entry.hunks))).toEqual([
      'src/value.ts head 1',
    ]);
  });

  it('gives a formatting-only symbol in a test file a test entry and no mechanical entry', async () => {
    expect(
      await bucket({
        base: { 'src/math.test.ts': MATH_BASE },
        head: { 'src/math.test.ts': MATH_HEAD },
      }),
    ).toEqual({ stories: [], mechanical: [], tests: ['src/math.test.ts unattached'] });
  });

  it('orders an entry’s hunks by line, not by symbol name or input order', async () => {
    const options = await optionsFor({
      base: {
        'src/gone.ts': GONE_BASE,
        'src/shapes.ts': SHAPES_BASE,
        'src/wiring.ts': WIRING_BASE,
        'src/a.ts': 'export const a = 1;\nexport const b = 2;\n',
      },
      head: {
        'src/shapes.ts': SHAPES_HEAD,
        'src/wiring.ts': WIRING_HEAD,
        'src/a.ts': 'export const a = 1;\nexport const b = 2;\n',
      },
    });
    const reversed = {
      ...options,
      formattingOnly: [...options.formattingOnly].reverse(),
      unattributedHunks: [...options.unattributedHunks].reverse(),
    };
    const starts = (result: BucketMechanicalResult): string[][] =>
      result.mechanicalChanges.map((entry) =>
        (entry.hunks ?? []).map((hunk) => `${String(hunk.oldStart)} ${String(hunk.newStart)}`),
      );

    expect(options.formattingOnly.map((change) => change.symbol.qualifiedName)).toEqual([
      'alpha',
      'zeta',
    ]);
    expect(starts(bucketMechanical(options))).toEqual([
      ['1 1', '6 1'],
      ['1 1', '14 14'],
      ['1 1', '12 12'],
    ]);
    expect(JSON.stringify(bucketMechanical(reversed).mechanicalChanges)).toBe(
      JSON.stringify(bucketMechanical(options).mechanicalChanges),
    );
  });
});
