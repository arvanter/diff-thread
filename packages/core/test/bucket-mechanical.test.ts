import { describe, expect, it } from 'vitest';
import {
  bucketMechanical,
  mapHunksToSymbols,
  type BucketMechanicalOptions,
  type BucketMechanicalResult,
} from '../src/pipeline/index.js';
import {
  FileDiffStatus,
  type FileDiff,
  type MechanicalChange,
  type TestChange,
} from '../src/types/index.js';
import { inMemoryChange, type InMemoryChange } from './helpers/in-memory-change.js';

interface Summary {
  stories: string[];
  mechanical: string[];
  tests: string[];
}

function describeMechanical(entry: MechanicalChange): string {
  const from = entry.oldFilePath === undefined ? '' : ` from ${entry.oldFilePath}`;

  return `${entry.filePath} ${entry.reason}${from}`;
}

function describeTest(entry: TestChange): string {
  return entry.attached
    ? `${entry.filePath} -> ${entry.exercisesSymbol.filePath}#${entry.exercisesSymbol.qualifiedName}`
    : `${entry.filePath} unattached`;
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
      mechanical: ['src/math.ts formatting-only'],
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
        'README.md not-in-project',
        'index.html not-in-project',
        'logo.png not-in-project',
        'scripts/tool.ts not-in-project',
        'src/assets/i18n/en.json not-in-project',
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
    ).toEqual({ stories: [], mechanical: ['src/wiring.ts outside-declarations'], tests: [] });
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
      mechanical: ['docs/empty.md not-in-project', 'src/empty.ts outside-declarations'],
      tests: [],
    });
  });

  it('sorts by path before reason, even when a path holds a character below a line break', async () => {
    const added = (path: string): FileDiff =>
      hunkless({ oldPath: path, newPath: path, status: FileDiffStatus.added });

    expect(
      (await bucket({ base: {}, head: {} }, [added('docs/a\tb'), added('docs/a')])).mechanical,
    ).toEqual(['docs/a not-in-project', 'docs/a\tb not-in-project']);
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
      mechanical: ['src/data.json not-in-project'],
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
        'img/b.png not-in-project from img/a.png',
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
      mechanical: ['src/util.ts outside-declarations from src/legacy/util.ts'],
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
