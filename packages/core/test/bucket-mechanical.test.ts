import { describe, expect, it, vi } from 'vitest';
import {
  bucketMechanical,
  mapHunksToSymbols,
  type BucketMechanicalOptions,
  type BucketMechanicalResult,
} from '../src/pipeline/index.js';
import {
  changedLineNumbers,
  FileDiffStatus,
  symbolIdToKey,
  type DiffHunk,
  type FileDiff,
  type MechanicalChange,
} from '../src/types/index.js';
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

describe('bucketMechanical: a test attached through a namespace', () => {
  it.each([
    { way: 'its name', line: "import { Money } from './money';" },
    { way: 'the name a barrel gives the file', line: "import { money } from './barrel';" },
  ])('links the test to the code in it, by $way', async ({ line }) => {
    const money = (value: string): string =>
      `export namespace Money {\n  export function add(): number {\n    return ${value};\n  }\n}\n`;
    const barrel = { 'src/barrel.ts': "export * as money from './money';\n" };
    const { tests } = await bucket({
      base: { ...barrel, 'src/money.ts': money('1') },
      head: {
        ...barrel,
        'src/money.ts': money('2'),
        'src/money.test.ts': `${line}\n\nexport const it = 1;\n`,
      },
    });

    expect(tests).toEqual(['src/money.test.ts -> src/money.ts#Money.add']);
  });
});

describe('bucketMechanical: what the changed tests import', () => {
  const CODE = {
    'src/cart.ts': CART_BASE,
    'src/math.ts': MATH_BASE,
    'src/index.ts': "export { total } from './cart';\nexport { sum as add } from './math';\n",
  };

  async function changedTestsOf(
    base: Readonly<Record<string, string>>,
    head: Readonly<Record<string, string>>,
  ): Promise<{ imported: string[]; unresolved: string[] }> {
    const options = await optionsFor({ base: { ...CODE, ...base }, head: { ...CODE, ...head } });
    const { imported, unresolved } = bucketMechanical(options).changedTests;

    return {
      imported: imported.map(({ filePath, qualifiedName }) => `${filePath}#${qualifiedName}`),
      unresolved: unresolved.map(({ filePath, specifier }) => `${filePath}: ${specifier}`),
    };
  }

  it('names what added and modified tests import, once, and not what a deleted test did', async () => {
    const before = "import { average } from './math';\n\nexport const before = average([1]);\n";
    const found = await changedTestsOf(
      { 'src/gone.test.ts': before, 'src/b.test.ts': before },
      {
        'src/b.test.ts': "import { total } from './index';\n\nexport const after = total([1]);\n",
        'src/a.test.ts':
          "import { Cart, total } from './cart';\n\nexport const both = [new Cart(), total([])];\n",
      },
    );

    expect(found).toEqual({ imported: ['src/cart.ts#Cart', 'src/cart.ts#total'], unresolved: [] });
  });

  it.each([
    { way: 'import()', code: "export const it = async () => import('./index');\n" },
    { way: 'require()', code: "export const it = () => require('./index');\n" },
    { way: 'a template without a gap', code: 'export const it = () => require(`./index`);\n' },
    {
      way: 'requireActual()',
      code: "export const it = () => jest.requireActual<object>('./index');\n",
    },
    {
      way: 'importActual()',
      code: "export const it = async () => vi.importActual('./index');\n",
    },
    { way: 'an import type', code: "export type It = typeof import('./index');\n" },
    { way: 'export from', code: "export { add } from './index';\n" },
    { way: 'export all', code: "export * from './index';\n" },
  ])('counts all that a file exports when a test loads it with $way', async ({ code }) => {
    const found = await changedTestsOf({}, { 'src/late.test.ts': code });

    expect(found).toEqual({ imported: ['src/cart.ts#total', 'src/math.ts#sum'], unresolved: [] });
  });

  it('counts nothing for a mock, a look at a path or a stylesheet that is not there', async () => {
    const found = await changedTestsOf(
      {},
      {
        'src/quiet.test.ts':
          "import './styles.css';\n\nvi.mock('./cart');\nexport const at = require.resolve('./math');\n",
      },
    );

    expect(found).toEqual({ imported: [], unresolved: [] });
  });

  it('counts a test that was renamed and edited', async () => {
    const test = (name: string): string =>
      `import { total } from './cart';\n\nexport const ${name} = total([1]);\nexport const more = total([2]);\nexport const most = total([3]);\n`;
    const options = await optionsFor({
      base: { ...CODE, 'src/old.test.ts': test('a') },
      head: { ...CODE, 'src/new.test.ts': test('b') },
      renames: { 'src/old.test.ts': 'src/new.test.ts' },
    });

    expect(bucketMechanical(options).changedTests.imported.map(symbolIdToKey)).toEqual([
      'repo:src/cart.ts#total',
    ]);
  });

  const NAMESPACE =
    'export namespace Money {\n  export function add(): number {\n    return 1;\n  }\n}\n';
  const CART_CLASS =
    'class Basket {\n  static make(): Basket {\n    return new Basket();\n  }\n}\n\n';

  it.each([
    {
      what: 'a namespace by its name',
      files: { 'src/money.ts': NAMESPACE },
      test: "import { Money } from './money';\n\nexport const it = Money.add();\n",
      imported: ['src/money.ts#Money'],
    },
    {
      what: 'a namespace inside a namespace',
      files: {
        'src/money.ts': `export namespace Shop {\n  ${NAMESPACE.trim()}\n}\nexport import Money = Shop.Money;\n`,
      },
      test: "import { Money } from './money';\n\nexport const it = Money.add();\n",
      imported: ['src/money.ts#Shop.Money'],
    },
    {
      what: 'a whole file under one name',
      files: { 'src/barrel.ts': "export * as cart from './cart';\n" },
      test: "import { cart } from './barrel';\n\nexport const it = cart.total([]);\n",
      imported: ['src/cart.ts#Cart', 'src/cart.ts#total'],
    },
    ...[
      "import Basket from './basket';\n",
      "import * as Basket from './basket';\n",
      "import Basket = require('./basket');\n",
      "const Basket = require('./basket');\n",
      "const Basket = import('./basket');\n",
    ].map((line) => ({
      what: `the one value of a file, with ${line.trim()}`,
      files: { 'src/basket.ts': `${CART_CLASS}export = Basket;\n` },
      test: `${line}\nexport const it = Basket;\n`,
      imported: ['src/basket.ts#Basket'],
    })),
    {
      what: 'the code an exported object holds',
      files: {
        'src/api.ts':
          "import { sum } from './math';\n\nfunction local(): number {\n  return 1;\n}\n\nexport = { sum, first: local };\n",
      },
      test: "const api = require('./api');\n\nexport const it = api;\n",
      imported: ['src/api.ts#export=', 'src/api.ts#local', 'src/math.ts#sum'],
    },
    {
      what: 'a file it only runs',
      files: {},
      test: "import './cart';\n\nexport const it = 1;\n",
      imported: ['src/cart.ts#Cart', 'src/cart.ts#total'],
    },
    {
      what: 'a whole file, with import cart = require()',
      files: {},
      test: "import cart = require('./cart');\n\nexport const it = cart;\n",
      imported: ['src/cart.ts#Cart', 'src/cart.ts#total'],
    },
  ])('counts $what', async ({ files, test, imported }) => {
    const found = await changedTestsOf(files, { ...files, 'src/one.test.ts': test });

    expect(found).toEqual({ imported, unresolved: [] });
  });

  it.each([
    { how: 'by name', helper: "export { total as sum } from '../src/cart';\n" },
    { how: 'with a star', helper: "export * from './more';\n" },
    {
      how: 'imported first',
      helper: "import { total } from '../src/cart';\n\nexport { total as sum };\n",
    },
    {
      how: 'as the default',
      helper: "import total from './more';\n\nexport default total;\n",
      name: 'default as sum',
    },
    { how: 'as a whole file under one name', helper: "export * as sum from './only';\n" },
    {
      how: 'as its one value',
      helper: "import only = require('./only');\n\nexport = only;\n",
      name: 'default as sum',
    },
    {
      how: 'beside a default and a star that are not asked for',
      helper:
        "import { average } from '../src/math';\n\nexport { total as sum } from '../src/cart';\nexport default average;\nexport * from './missing';\n",
    },
  ])(
    'follows what a file outside the project passes on, $how',
    async ({ helper, name = 'sum' }) => {
      const files = {
        'test/more.ts':
          "export { total as sum, total as default } from '../src/cart';\nexport { average } from '../src/math';\n",
        'test/only.ts': "export { total } from '../src/cart';\n",
        'test/helper.ts': `${helper}export { average as other } from '../src/math';\n`,
      };
      const options = await optionsFor({
        base: { ...CODE, ...files },
        head: {
          ...CODE,
          ...files,
          'test/one.test.ts': `import { ${name} } from './helper';\n\nexport const it = sum([]);\n`,
        },
        outsideProject: ['test/more.ts', 'test/only.ts', 'test/helper.ts', 'test/one.test.ts'],
      });

      expect(bucketMechanical(options).changedTests).toEqual({
        imported: [{ repoId: 'repo', filePath: 'src/cart.ts', qualifiedName: 'total' }],
        unresolved: [],
      });
    },
  );

  it('follows what a file named as a test passes on, and not what it only uses', async () => {
    const files = {
      'src/__tests__/tools.ts':
        "import { sum } from '../math';\n\nexport { total } from '../cart';\nexport const three = sum([1, 2]);\n",
    };
    const found = await changedTestsOf(files, {
      ...files,
      'src/one.test.ts':
        "import { three, total } from './__tests__/tools';\n\nexport const it = total([three]);\n",
    });

    expect(found).toEqual({ imported: ['src/cart.ts#total'], unresolved: [] });
  });

  it.each([
    { how: 'by name', line: "import { price } from './shop';", names: ['price'] },
    { how: 'as the default', line: "import shop from './shop';", names: ['label', 'price'] },
    { how: 'with require()', line: "const shop = require('./shop');", names: ['label', 'price'] },
  ])('counts what a CommonJS file in JavaScript exports, $how', async ({ line, names }) => {
    const shop =
      'const price = () => 1;\nconst label = () => price();\n\nmodule.exports = { price, label };\n';
    const options = await optionsFor({
      base: { ...CODE, 'src/shop.js': shop },
      head: {
        ...CODE,
        'src/shop.js': shop,
        'src/one.test.ts': `${line}\n\nexport const it = 1;\n`,
      },
      compilerOptions: { allowJs: true, esModuleInterop: true },
    });

    expect(bucketMechanical(options).changedTests).toEqual({
      imported: names.map((qualifiedName) => ({
        repoId: 'repo',
        filePath: 'src/shop.js',
        qualifiedName,
      })),
      unresolved: [],
    });
  });

  it('follows the object that a test helper in JavaScript exports', async () => {
    const files = {
      'src/__tests__/tools.js':
        "const { total } = require('../cart');\nconst { sum } = require('../math');\n\nconst own = () => sum([1, 2]);\n\nmodule.exports = { cost: total, own };\n",
    };
    const options = await optionsFor({
      base: { ...CODE, ...files },
      head: {
        ...CODE,
        ...files,
        'src/one.test.ts':
          "import { cost, own } from './__tests__/tools';\n\nexport const it = cost([own()]);\n",
      },
      compilerOptions: { allowJs: true },
    });

    expect(bucketMechanical(options).changedTests).toEqual({
      imported: [{ repoId: 'repo', filePath: 'src/cart.ts', qualifiedName: 'total' }],
      unresolved: [],
    });
  });

  it.each([
    { how: 'by name', barrel: "export { lost } from './missing';\n", names: '{ lost }' },
    { how: 'with a star', barrel: "export * from './missing';\n", names: '{ lost }' },
    { how: 'with a star, all of it', barrel: "export * from './missing';\n", names: '* as lost' },
    { how: 'with a star behind a star', barrel: "export * from './star';\n", names: '* as lost' },
    { how: 'in a circle', barrel: "export { lost } from './broken';\n", names: '{ lost }' },
  ])('lists an import that leads to a file that is not there, $how', async ({ barrel, names }) => {
    const star = "export * from './missing';\n";
    const files = {
      'src/broken.ts': barrel,
      'src/star.ts': star,
      'test/broken.ts': barrel,
      'test/star.ts': star,
    };
    const options = await optionsFor({
      base: { ...CODE, ...files },
      head: {
        ...CODE,
        ...files,
        'src/one.test.ts': `import ${names} from './broken';\n\nexport const it = lost;\n`,
        'test/two.test.ts': `import ${names} from './broken';\n\nexport const it = lost;\n`,
      },
      outsideProject: ['test/broken.ts', 'test/star.ts', 'test/two.test.ts'],
    });

    expect(bucketMechanical(options).changedTests).toEqual({
      imported: [],
      unresolved: ['src/one.test.ts', 'test/two.test.ts'].map((filePath) => ({
        repoId: 'repo',
        filePath,
        specifier: './broken',
      })),
    });
  });

  it('follows a whole file outside the project through its names and its stars', async () => {
    const files = {
      'test/all.ts': "export { sum } from '../src/math';\nexport * from './more';\n",
      'test/more.ts': "export { total } from '../src/cart';\n",
    };
    const options = await optionsFor({
      base: { ...CODE, ...files },
      head: {
        ...CODE,
        ...files,
        'test/one.test.ts': "import * as all from './all';\n\nexport const it = all;\n",
      },
      outsideProject: ['test/all.ts', 'test/more.ts', 'test/one.test.ts'],
    });

    expect(bucketMechanical(options).changedTests.imported.map(symbolIdToKey)).toEqual([
      'repo:src/cart.ts#total',
      'repo:src/math.ts#sum',
    ]);
  });

  it('links a test to no code that it reaches only through another test file', async () => {
    const files = {
      'src/__tests__/tools.ts': "export { total } from '../cart';\n",
      'src/cart.ts': CART_BASE,
    };
    const { tests } = await bucket({
      base: files,
      head: {
        ...files,
        'src/cart.ts': CART_HEAD,
        'src/one.test.ts':
          "import { total } from './__tests__/tools';\n\nexport const it = total([]);\n",
      },
    });

    expect(tests).toEqual(['src/one.test.ts unattached']);
  });

  it('looks for nothing in an installed package', async () => {
    const files = {
      'node_modules/lib/index.d.ts':
        "export * from './missing';\nexport { tool } from './missing';\n",
      'src/barrel.ts': "export { tool } from 'lib';\n",
    };
    const found = await changedTestsOf(files, {
      ...files,
      'src/one.test.ts':
        "import { lib } from 'lib';\nimport { tool } from './barrel';\n\nexport const it = [lib, tool];\n",
    });

    expect(found).toEqual({ imported: [], unresolved: [] });
  });

  it('goes by both ends of the path that a pattern module stands for', async () => {
    const files = {
      'src/files.d.ts': "declare module '*.svg';\ndeclare module 'raw:*';\n",
    };
    const found = await changedTestsOf(files, {
      ...files,
      'src/one.test.ts':
        "import a from './a.svg';\nimport b from 'raw:./b.txt';\nimport c from './c.png';\nimport d from 'url:./d.txt';\n\nexport const it = [a, b, c, d];\n",
    });

    expect(found.unresolved).toEqual(['src/one.test.ts: ./c.png', 'src/one.test.ts: url:./d.txt']);
  });

  it('does not call an import lost that leads to a file that holds no code', async () => {
    const files = {
      'src/data.json': '{ "a": 1 }\n',
      'src/barrel.ts': "export { default as data } from './data.json';\n",
    };
    const found = await changedTestsOf(files, {
      ...files,
      'src/one.test.ts': "import { data } from './barrel';\n\nexport const it = data;\n",
    });

    expect(found).toEqual({ imported: [], unresolved: [] });
  });

  it('does not call an import lost that is there and holds no code', async () => {
    const files = {
      'src/files.d.ts':
        "declare module '*.svg' {\n  const path: string;\n  export default path;\n}\n",
      'src/data.json': '{ "a": 1 }\n',
    };
    const found = await changedTestsOf(files, {
      ...files,
      'src/one.test.ts':
        "import icon from './icon.svg';\nimport data from './data.json';\n\nexport const it = [icon, data, require('./data.json')];\n",
    });

    expect(found).toEqual({ imported: [], unresolved: [] });
  });

  it('comes to an end when files pass each other on', async () => {
    const files = {
      'src/one.ts': "export * from './two';\nexport { total } from './cart';\n",
      'src/two.ts': "export * from './one';\n",
    };
    const outside = {
      'test/one.ts': "export * from './two';\nexport { total } from '../src/cart';\n",
      'test/two.ts': "export * from './one';\n",
    };
    const options = await optionsFor({
      base: { ...CODE, ...files, ...outside },
      head: {
        ...CODE,
        ...files,
        ...outside,
        'src/a.test.ts': "import * as all from './two';\n\nexport const it = all;\n",
        'test/b.test.ts': "import * as all from './two';\n\nexport const it = all;\n",
      },
      outsideProject: ['test/one.ts', 'test/two.ts', 'test/b.test.ts'],
    });

    expect(bucketMechanical(options).changedTests).toEqual({
      imported: [{ repoId: 'repo', filePath: 'src/cart.ts', qualifiedName: 'total' }],
      unresolved: [],
    });
  });

  it('lists each import it could not resolve once, by file and then by what is imported', async () => {
    const lost = [
      "import { cart } from '@app/cart';",
      "import * as missing from './missing';",
      "import { again } from './missing';",
      '',
      'export const load = async (name: string) => [',
      '  await import(`./${name}`),',
      '  require(',
      '    name,',
      '  ),',
      "  require('./also-missing'),",
      '];',
      '',
    ].join('\n');
    const found = await changedTestsOf(
      { 'src/gone.test.ts': "import { gone } from './gone';\n\nexport const it = gone();\n" },
      { 'src/b.test.ts': lost, 'src/a.test.ts': "export * from './zzz';\n" },
    );

    expect(found.unresolved).toEqual([
      'src/a.test.ts: ./zzz',
      'src/b.test.ts: ./also-missing',
      'src/b.test.ts: ./missing',
      'src/b.test.ts: @app/cart',
      'src/b.test.ts: import(`./${name}`)',
      'src/b.test.ts: require(name)',
    ]);
  });

  interface Imports {
    /** Of a changed test in `src/`. */
    test: string;
    files?: Readonly<Record<string, string>>;
    options?: Pick<InMemoryChange, 'compilerOptions' | 'ignoresCase' | 'outsideProject'>;
  }

  const JAVASCRIPT = { compilerOptions: { allowJs: true, esModuleInterop: true } };

  async function importsOf({ test, files = {}, options = {} }: Imports): Promise<{
    imported: string[];
    unresolved: string[];
  }> {
    const change = await optionsFor({
      base: { ...CODE, ...files },
      head: { ...CODE, ...files, 'src/one.test.ts': `${test}\nexport const it = 1;\n` },
      ...options,
    });
    const { imported, unresolved } = bucketMechanical(change).changedTests;

    return {
      imported: imported.map(({ filePath, qualifiedName }) => `${filePath}#${qualifiedName}`),
      unresolved: unresolved.map(({ specifier }) => specifier),
    };
  }

  it.each([
    {
      what: 'whose name has other letters in capitals',
      files: { 'src/data.json': '{}\n' },
      specifier: './Data.json',
      options: { ignoresCase: true },
    },
    {
      what: 'of a script file with other letters in capitals',
      files: {},
      specifier: '../src/Cart.ts',
      options: { ignoresCase: true },
    },
    {
      what: 'of a script file that TypeScript doesn’t take',
      files: {},
      specifier: './cart.ts',
      options: { compilerOptions: { moduleSuffixes: ['.web'] } },
    },
    {
      what: 'of a file outside the repository',
      files: { '../settings.json': '{}\n' },
      specifier: '../../settings.json',
    },
    {
      what: 'of a file by its name alone, as if it were a package',
      files: { 'src/data.json': '{}\n' },
      specifier: 'data.json',
    },
  ])('calls an import lost $what', async ({ files, specifier, options = {} }) => {
    const found = await importsOf({ files, options, test: `import '${specifier}';\n` });

    expect(found).toEqual({ imported: [], unresolved: [specifier] });
  });

  it('calls an import lost when the folder can’t be looked into', async () => {
    const change = await optionsFor({
      base: CODE,
      head: { ...CODE, 'src/one.test.ts': "import './data.json';\n" },
    });

    vi.spyOn(change.projects.head.project.getFileSystem(), 'readDirSync').mockImplementation(() => {
      throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });
    });

    expect(bucketMechanical(change).changedTests.unresolved).toHaveLength(1);
  });

  it.each([
    { what: 'a default export that isn’t there', code: 'export const one = 1;\n' },
    { what: 'an export of a name that isn’t there', code: 'export default gone;\n' },
  ])('calls an import lost of $what', async ({ code }) => {
    expect(
      await importsOf({ files: { 'src/api.ts': code }, test: "import api from './api';\n" }),
    ).toEqual({ imported: [], unresolved: ['./api'] });
  });

  it.each([
    { how: 'under its own name', code: 'module.exports = { sum };\n', name: 'sum' },
    { how: 'under another name', code: 'module.exports = { add: sum };\n', name: 'add' },
    { how: 'as a variable', code: 'const add = sum;\n\nmodule.exports = { add };\n', name: 'add' },
  ])('counts the code that a name of an exported object stands for, $how', async (row) => {
    const { imported, unresolved } = await importsOf({
      files: {
        'src/api.js': `const { sum } = require('./math');\nconst other = make('./cart');\n\n${row.code}`,
      },
      options: JAVASCRIPT,
      test: `import { ${row.name} } from './api';\n`,
    });

    expect(imported).toContain('src/math.ts#sum');
    expect(imported.filter((name) => name.startsWith('src/cart.ts'))).toEqual([]);
    expect(unresolved).toEqual([]);
  });

  it('follows no call but require', async () => {
    const { imported } = await importsOf({
      files: { 'src/api.js': "module.exports = { cart: make('./cart') };\n" },
      options: JAVASCRIPT,
      test: "const api = require('./api');\n",
    });

    expect(imported.filter((name) => name.startsWith('src/cart.ts'))).toEqual([]);
  });

  it('looks for nothing in an installed file that the project reads', async () => {
    const found = await importsOf({
      files: {
        'node_modules/kit/index.js': "module.exports = { run: require('./gone') };\n",
        'node_modules/kit/package.json': '{ "name": "kit", "main": "index.js" }\n',
        'src/api.ts': "export { run } from 'kit';\n",
      },
      options: { compilerOptions: { allowJs: true, maxNodeModuleJsDepth: 1 } },
      test: "import { run } from './api';\n",
    });

    expect(found.unresolved).toEqual([]);
  });

  it.each([
    {
      what: 'to what an exported object holds',
      files: { 'src/api.ts': "import { total } from './cart';\n\nexport default { total };\n" },
      test: "import api from './api';\n",
    },
    {
      what: 'through JavaScript that the project leaves out',
      files: { 'src/api.js': "export { total } from './cart';\n" },
      outsideProject: ['src/api.js'],
      test: "import { total } from './api';\n",
    },
    {
      what: 'through a re-export of JavaScript that the project leaves out',
      files: {
        'src/api.ts': "export { total } from './legacy';\n",
        'src/legacy.js': "export { total } from './cart';\n",
      },
      outsideProject: ['src/legacy.js'],
      test: "import { total } from './api';\n",
    },
  ])('doesn’t attach a test $what, though that counts as imported', async (row) => {
    const { files, outsideProject = [], test } = row;
    const result = bucketMechanical(
      await optionsFor({
        base: { ...CODE, ...files },
        head: {
          ...CODE,
          ...files,
          'src/cart.ts': CART_BASE.replace('items.length', 'items.length + 1'),
          'src/one.test.ts': `${test}\nexport const it = 1;\n`,
        },
        outsideProject,
      }),
    );

    expect(result.changedTests.imported.map(({ qualifiedName }) => qualifiedName)).toContain(
      'total',
    );
    expect(result.testChanges.map(({ attached }) => attached)).toEqual([false]);
  });

  it.each([
    {
      what: 'a property of something installed',
      files: {
        'node_modules/kit/index.d.ts':
          'export declare function slice(): { reducer: () => number };\n',
        'src/slice.ts':
          "import { slice } from 'kit';\n\nexport const cart = slice();\nexport default cart.reducer;\n",
      },
      test: "import reducer from './slice';\n",
      imported: ['src/slice.ts#default'],
    },
    {
      what: 'a value that has no type',
      files: { 'src/url.ts': 'export default process.env.URL;\n' },
      test: "import url from './url';\n",
      imported: ['src/url.ts#default'],
    },
    {
      what: 'an object, and what it holds by name',
      files: {
        'src/api.ts': "import { sum } from './math';\n\nexport default { sum, one: () => 1 };\n",
      },
      test: "import api from './api';\n",
      imported: ['src/api.ts#default', 'src/math.ts#sum'],
    },
    {
      what: 'an object by its name',
      files: {
        'src/api.ts':
          "import { sum } from './math';\n\nconst api = { add: sum } as const;\n\nexport default api;\n",
      },
      test: "import api from './api';\n",
      imported: ['src/api.ts#api', 'src/math.ts#sum'],
    },
    {
      what: 'another name for code, with a type',
      files: {
        'src/api.ts':
          "import { sum } from './math';\n\nexport default { all: { ...{ sum } } } satisfies object;\n",
      },
      test: "import api from './api';\n",
      imported: ['src/api.ts#default', 'src/math.ts#sum'],
    },
  ])('counts a default export that is $what', async ({ files, test, imported }) => {
    expect(await importsOf({ files, test })).toEqual({ imported, unresolved: [] });
  });

  const TAX = 'const tax = () => 1;\n\nmodule.exports = { tax };\n';

  it.each([
    { how: 'as it is', code: "module.exports = require('./tax');\n" },
    { how: 'in an object', code: "module.exports = { tax: require('./tax'), one: 1 };\n" },
    { how: 'spread in an object', code: "module.exports = { ...require('./tax'), one: 1 };\n" },
    { how: 'under a name', code: "exports.tax = require('./tax');\n" },
    {
      how: 'beside its one value',
      code: "const { tax } = require('./tax');\n\nmodule.exports = () => 2;\nmodule.exports.tax = tax;\n",
    },
  ])('follows a file that a CommonJS file passes on $how', async ({ code }) => {
    const { imported, unresolved } = await importsOf({
      files: { 'src/tax.js': TAX, 'src/shop.js': code },
      options: JAVASCRIPT,
      test: "const shop = require('./shop');\n",
    });

    expect(imported.filter((name) => !name.endsWith('#<module>'))).toEqual(['src/tax.js#tax']);
    expect(unresolved).toEqual([]);
  });

  it('comes to an end when files hold each other in the objects they export', async () => {
    const holding = (other: string): string =>
      `const other = require('./${other}');\nconst ${other}Own = () => 1;\n\nmodule.exports = { other, own: ${other}Own };\n`;
    const { imported, unresolved } = await importsOf({
      files: { 'src/a.js': holding('b'), 'src/b.js': holding('a') },
      options: JAVASCRIPT,
      test: "import a from './a';\n",
    });

    expect(imported.filter((name) => !name.endsWith('#<module>'))).toEqual([
      'src/a.js#bOwn',
      'src/b.js#aOwn',
    ]);
    expect(unresolved).toEqual([]);
  });

  it('counts the JavaScript beside the types that are written for it', async () => {
    const found = await importsOf({
      files: {
        'src/tax.js': 'export const tax = () => 1;\n',
        'src/tax.d.ts': 'export declare const tax: () => number;\n',
      },
      options: JAVASCRIPT,
      test: "import { tax } from './tax.js';\n",
    });

    expect(found).toEqual({ imported: ['src/tax.d.ts#tax', 'src/tax.js#tax'], unresolved: [] });
  });

  it('lists a file that is only run and isn’t there, unless it is a stylesheet', async () => {
    const found = await importsOf({
      test: "import './gone';\nimport '@app/register';\nimport './a.css';\nimport '@app/b.scss?inline';\n",
    });

    expect(found.unresolved).toEqual(['./gone', '@app/register']);
  });

  it('doesn’t take a pattern module for an answer that says nothing of what it stands for', async () => {
    const found = await importsOf({
      files: {
        'src/shims.d.ts': "declare module '*';\ndeclare module '@app/*';\ndeclare module '*.js';\n",
      },
      test: "import a from '@app/cart';\nimport b from './gone.js';\nimport c from './gone';\n",
    });

    expect(found.unresolved).toEqual(['./gone', './gone.js', '@app/cart']);
  });

  it('goes by the exact name of a module that is declared without a pattern', async () => {
    const found = await importsOf({
      files: { 'src/shims.d.ts': "declare module 'made-up';\n" },
      test: "import a from 'made-up';\nimport b from 'made-up/more';\n",
    });

    expect(found.unresolved).toEqual(['made-up/more']);
  });

  it('does not call Node’s own modules lost when their types aren’t there, or a file with a query', async () => {
    const found = await importsOf({
      files: { 'src/icon.svg': '<svg />\n' },
      test: "import fs from 'fs';\nimport { join } from 'path/posix';\nimport test from 'node:test';\nimport { it as bunIt } from 'bun:test';\nimport icon from './icon.svg?raw';\n",
    });

    expect(found.unresolved).toEqual([]);
  });

  it('does not call a re-export lost that leads to a package without types', async () => {
    const files = {
      'node_modules/plain/index.js': 'module.exports = 1;\n',
      'node_modules/plain/package.json': '{ "name": "plain", "main": "index.js" }\n',
      'src/barrel.ts':
        "export { default as plain } from 'plain';\nexport { total } from './cart';\n",
    };

    expect(await importsOf({ files, test: "import * as all from './barrel';\n" })).toEqual({
      imported: ['src/cart.ts#total'],
      unresolved: [],
    });
  });

  it('follows a re-export through JavaScript that the project leaves out', async () => {
    const files = {
      'src/barrel.ts': "export { old } from './legacy';\n",
      'src/legacy.js': "export { total as old } from './cart';\n",
    };

    expect(
      await importsOf({
        files,
        options: { outsideProject: ['src/legacy.js'] },
        test: "import { old } from './barrel';\n",
      }),
    ).toEqual({ imported: ['src/cart.ts#total'], unresolved: [] });
  });

  it('counts all that a CommonJS helper outside the project loads', async () => {
    const files = {
      'test/helper.js':
        "const { total } = require('../src/cart');\n\nmodule.exports = { cost: total };\n",
    };

    expect(
      await importsOf({
        files,
        options: { outsideProject: Object.keys(files) },
        test: "const { cost } = require('../test/helper');\n",
      }),
    ).toEqual({ imported: ['src/cart.ts#Cart', 'src/cart.ts#total'], unresolved: [] });
  });

  const CIRCLE = {
    'test/a.ts': "export * from './b';\nexport const own = 1;\n",
    'test/b.ts':
      "export * as whole from './a';\nexport { own as mine } from './a';\nexport { own } from './a';\nexport { total } from '../src/cart';\n",
    'test/c.ts': "export * as a from './a';\nexport * as b from './b';\n",
    'test/self.ts': "export * as self from './self';\nexport { total } from '../src/cart';\n",
  };

  it.each([
    "import { a, b } from '../test/c';",
    "import { b, a } from '../test/c';",
    "import { own, total } from '../test/a';",
    "import { mine, total } from '../test/b';",
    "import { self, total } from '../test/self';",
  ])(
    'gives one answer for files that pass each other on, whatever comes first: %s',
    async (test) => {
      expect(
        await importsOf({
          files: CIRCLE,
          options: { outsideProject: [...Object.keys(CIRCLE), 'src/one.test.ts'] },
          test: `${test}\n`,
        }),
      ).toEqual({ imported: ['src/cart.ts#total'], unresolved: [] });
    },
  );

  it.each([
    { way: 'by its name', test: "import { mine } from '../test/x';" },
    { way: 'through a star', test: "import { mine } from '../test/star';" },
    {
      way: 'by its name after a star',
      test: "import { mine } from '../test/star';\nimport { mine as m } from '../test/x';",
    },
  ])('calls a name lost that only leads round in a circle, $way', async ({ test }) => {
    const files = {
      'test/star.ts': "export * from './x';\n",
      'test/x.ts': "export { mine } from './y';\n",
      'test/y.ts': "export { mine } from './x';\n",
    };
    const { unresolved } = await importsOf({
      files,
      options: { outsideProject: [...Object.keys(files), 'src/one.test.ts'] },
      test: `${test}\n`,
    });

    expect(unresolved).toEqual(
      ['../test/star', '../test/x'].filter((specifier) => test.includes(specifier)),
    );
  });

  it('is empty when no test changed', async () => {
    expect(await changedTestsOf({}, { 'src/new.ts': 'export const one = 1;\n' })).toEqual({
      imported: [],
      unresolved: [],
    });
  });
});
