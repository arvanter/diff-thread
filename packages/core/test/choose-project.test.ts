import type * as Fs from 'node:fs';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chooseProject, type ProjectChoice } from '../src/pipeline/index.js';
import { FileDiffStatus, type FileDiff } from '../src/types/index.js';

const listing = vi.hoisted(() => ({ reversed: false, refused: '' }));

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof Fs>();

  const readdirSync = (path: string): string[] => {
    if (listing.refused !== '' && path.endsWith(listing.refused)) {
      throw Object.assign(new Error(`EACCES: permission denied, scandir '${path}'`), {
        code: 'EACCES',
      });
    }

    const names = actual.readdirSync(path);

    return listing.reversed ? names.reverse() : names;
  };

  return { ...actual, readdirSync };
});

type Tree = Record<string, string | object>;

interface Change {
  head: Tree;
  /** The same as the head when left out. */
  base?: Tree;
  changed: string[];
  deleted?: string[];
}

const CODE = 'export {};\n';
const OPTIONS = { compilerOptions: { strict: true } };

const folders: string[] = [];

afterEach(async () => {
  listing.reversed = false;
  listing.refused = '';

  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true });
  }
});

async function writeTree(root: string, tree: Tree): Promise<void> {
  await mkdir(root, { recursive: true });

  for (const [path, content] of Object.entries(tree)) {
    const file = join(root, path);

    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, typeof content === 'string' ? content : JSON.stringify(content));
  }
}

function fileDiff(path: string, status: FileDiffStatus): FileDiff {
  return { repoId: 'repo', oldPath: path, newPath: path, status, binary: false, hunks: [] };
}

function codeFor({ changed, deleted = [] }: Change): Tree {
  return Object.fromEntries([...changed, ...deleted].map((path) => [path, CODE]));
}

async function choose(change: Change, order: 'as given' | 'reversed' = 'as given') {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'dt-choose-')));
  const [basePath, headPath, repoRoot] = [join(root, 'b'), join(root, 'h'), join(root, 'repo')];
  const head = { ...codeFor({ ...change, deleted: [] }), ...change.head };
  const files = [
    ...change.changed.map((path) => fileDiff(path, FileDiffStatus.modified)),
    ...(change.deleted ?? []).map((path) => fileDiff(path, FileDiffStatus.deleted)),
  ];

  folders.push(root);
  await mkdir(repoRoot);
  await writeTree(headPath, head);
  await writeTree(basePath, change.base ?? { ...codeFor(change), ...head });
  listing.reversed = order === 'reversed';

  return chooseProject({
    files: order === 'reversed' ? files.reverse() : files,
    revisions: { repoRoot, basePath, headPath },
  });
}

async function chosen(change: Change): Promise<string> {
  const { projects } = await choose(change);

  expect(projects).toHaveLength(1);

  return projects[0]?.project ?? '';
}

function counts({ projects }: ProjectChoice): Record<string, number> {
  return Object.fromEntries(projects.map(({ project, changedFiles }) => [project, changedFiles]));
}

async function refusal(change: Change): Promise<string> {
  const error: unknown = await choose(change).catch((thrown: unknown) => thrown);

  expect(error).toBeInstanceOf(Error);

  return (error as Error).message;
}

const VITE = {
  'tsconfig.json': {
    files: [],
    references: [{ path: './tsconfig.app.json' }, { path: './tsconfig.node.json' }],
  },
  'tsconfig.app.json': { include: ['src'] },
  'tsconfig.node.json': { include: ['vite.config.ts'] },
};

const inFolder = (folder: string, tree: Tree): Tree =>
  Object.fromEntries(Object.entries(tree).map(([path, content]) => [`${folder}/${path}`, content]));

const NX_LIBRARY = {
  'tsconfig.json': {
    extends: '../../tsconfig.base.json',
    files: [],
    include: [],
    references: [{ path: './tsconfig.lib.json' }, { path: './tsconfig.spec.json' }],
  },
  'tsconfig.lib.json': {
    extends: './tsconfig.json',
    include: ['src/**/*.ts'],
    exclude: ['src/**/*.spec.ts'],
  },
  'tsconfig.spec.json': { extends: './tsconfig.json', include: ['src/**/*.spec.ts'] },
};

const NX = {
  'tsconfig.base.json': {
    ...OPTIONS,
    exclude: ['node_modules', 'tmp'],
  },
  ...inFolder('libs/a', NX_LIBRARY),
  ...inFolder('libs/b', NX_LIBRARY),
};

describe('chooseProject', { timeout: 60_000 }, () => {
  describe('the project that holds the changed files', () => {
    it('is found further down, and with another name', async () => {
      const head = { 'apps/web/tsconfig.app.json': { include: ['src'] } };

      expect(await chosen({ head, changed: ['apps/web/src/a.ts', 'apps/web/src/b/c.ts'] })).toBe(
        'apps/web/tsconfig.app.json',
      );
    });

    it('is found through a config of references that it also extends', async () => {
      const head = {
        'tsconfig.json': { ...OPTIONS, files: [], references: [{ path: './config/app' }] },
        'config/app/tsconfig.json': { extends: '../../tsconfig.json', include: ['../../src'] },
      };

      expect(await chosen({ head, changed: ['src/a.ts'] })).toBe('config/app/tsconfig.json');
    });

    it('may only reach them by imports, as an Angular app does', async () => {
      const head = {
        'tsconfig.json': { ...OPTIONS, files: [], references: [{ path: './tsconfig.app.json' }] },
        'tsconfig.app.json': { extends: './tsconfig.json', files: ['src/main.ts'] },
        'tsconfig.spec.json': { extends: './tsconfig.json', include: ['src/**/*.spec.ts'] },
        'src/main.ts': "import './app/app.js';\n",
        'src/app/app.ts': "import { Card } from './card.js';\nexport const app = Card;\n",
      };

      expect(await chosen({ head, changed: ['src/app/card.ts', 'src/app/app.ts'] })).toBe(
        'tsconfig.app.json',
      );
    });

    it('is the app that imports them, also when the config of its tests lists them', async () => {
      const head = {
        'tsconfig.json': {
          ...OPTIONS,
          files: [],
          references: [{ path: './tsconfig.app.json' }, { path: './tsconfig.spec.json' }],
        },
        'tsconfig.app.json': { extends: './tsconfig.json', files: ['src/main.ts'] },
        'tsconfig.spec.json': { extends: './tsconfig.json', include: ['src/**/*.ts'] },
        'src/main.ts': "import './app/card';\n",
      };

      expect(await chosen({ head, changed: ['src/app/card.ts'] })).toBe('tsconfig.app.json');
      expect(await choose({ head, changed: ['src/main.ts', 'src/app/card.ts'] })).toEqual({
        projects: [{ project: 'tsconfig.app.json', changedFiles: 2, heldFiles: 2 }],
        totalFiles: 2,
      });
    });

    it('may hold a file of a library by its imports, and then nobody is asked', async () => {
      const head = {
        'app/tsconfig.json': { include: ['src'] },
        'app/src/main.ts': "import '../../lib/src/a.js';\n",
        'lib/tsconfig.json': { include: ['src'] },
      };

      expect(await chosen({ head, changed: ['app/src/main.ts', 'lib/src/a.ts'] })).toBe(
        'app/tsconfig.json',
      );
    });

    it('is not decided by tests and their helpers beside other code', async () => {
      const head = {
        'tsconfig.json': { include: ['src'] },
        'tsconfig.test.json': { include: ['src', 'test'] },
      };
      const changed = ['src/a.ts', 'src/a.test.ts', 'test/helpers/make.ts', 'test/a.spec.ts'];

      expect(await choose({ head, changed })).toEqual({
        projects: [{ project: 'tsconfig.json', changedFiles: 1, heldFiles: 1 }],
        totalFiles: 1,
      });
    });

    it('is decided by tests and helpers when nothing else changed', async () => {
      const head = {
        'tsconfig.json': { include: ['src'] },
        'tsconfig.test.json': { include: ['src', 'test'] },
      };

      expect(await choose({ head, changed: ['test/helpers/make.ts', 'test/a.test.ts'] })).toEqual({
        projects: [{ project: 'tsconfig.test.json', changedFiles: 2, heldFiles: 2 }],
        totalFiles: 2,
      });
    });

    it('is looked up on the base side for a deleted file', async () => {
      const tree = {
        'a/tsconfig.json': { include: ['src'] },
        'b/tsconfig.json': { files: ['only.ts'] },
        'b/only.ts': CODE,
      };

      expect(await chosen({ head: tree, changed: [], deleted: ['a/src/gone.ts'] })).toBe(
        'a/tsconfig.json',
      );
    });

    it('is one that is there on both sides', async () => {
      const both = { 'tsconfig.json': { include: ['src'] }, 'src/a.ts': CODE };
      const head = { ...both, 'src/tsconfig.json': { include: ['.'] } };

      expect(await chosen({ base: both, head, changed: ['src/a.ts'] })).toBe('tsconfig.json');
    });

    it('leaves out files that are in no project, and counts them', async () => {
      const head = { 'app/tsconfig.json': { include: ['src'] } };

      expect(await choose({ head, changed: ['app/src/a.ts', 'scripts/b.js'] })).toEqual({
        projects: [{ project: 'app/tsconfig.json', changedFiles: 1, heldFiles: 1 }],
        totalFiles: 2,
      });
    });

    it('may have an error in its config, which the loader explains', async () => {
      const head = { 'tsconfig.json': '{ "include": ["src"], "extends": "./gone.json" }' };

      expect(await chosen({ head, changed: ['src/a.ts'] })).toBe('tsconfig.json');
    });
  });

  describe('common setups', () => {
    const SETUPS: { setup: string; change: Change; project: string }[] = [
      {
        setup: 'the three configs of Vite',
        change: { head: VITE, changed: ['src/app.tsx', 'vite.config.ts'] },
        project: 'tsconfig.app.json',
      },
      {
        setup: 'the three configs of Vite next to another package',
        change: {
          head: {
            ...inFolder('apps/web', VITE),
            'packages/ui/tsconfig.json': { include: ['src'] },
          },
          changed: ['apps/web/src/app.tsx'],
        },
        project: 'apps/web/tsconfig.app.json',
      },
      {
        setup: 'a config at the top for scripts only',
        change: {
          head: {
            'tsconfig.json': { include: ['scripts'] },
            'packages/a/tsconfig.json': { include: ['src'] },
          },
          changed: ['packages/a/src/a.ts'],
        },
        project: 'packages/a/tsconfig.json',
      },
      {
        setup: 'tsconfig.json beside tsconfig.build.json',
        change: {
          head: {
            'tsconfig.json': { include: ['src', 'test'] },
            'tsconfig.build.json': { extends: './tsconfig.json', include: ['src'] },
            'test/a.test.ts': CODE,
          },
          changed: ['src/a.ts'],
        },
        project: 'tsconfig.build.json',
      },
      {
        setup: 'tsconfig.json beside tsconfig.build.json, with a helper of tests',
        change: {
          head: {
            'tsconfig.json': { include: ['src', 'test'] },
            'tsconfig.build.json': { extends: './tsconfig.json', include: ['src'] },
            'test/a.test.ts': CODE,
          },
          changed: ['src/a.ts', 'test/make.ts'],
        },
        project: 'tsconfig.json',
      },
      {
        setup: 'NestJS',
        change: {
          head: {
            'tsconfig.json': OPTIONS,
            'tsconfig.build.json': {
              extends: './tsconfig.json',
              exclude: ['node_modules', 'test', 'dist', '**/*spec.ts'],
            },
            'test/app.e2e-spec.ts': CODE,
          },
          changed: ['src/app.service.ts', 'src/app.service.spec.ts'],
        },
        project: 'tsconfig.build.json',
      },
      {
        setup: 'tests in a folder with a config of its own',
        change: {
          head: {
            'tsconfig.json': { include: ['src'] },
            'test/tsconfig.json': { include: ['.', '../src'] },
          },
          changed: ['src/a.ts', 'test/make.ts'],
        },
        project: 'tsconfig.json',
      },
      {
        setup: 'an Angular library',
        change: {
          head: {
            'tsconfig.json': OPTIONS,
            'projects/ui/tsconfig.lib.json': {
              extends: '../../tsconfig.json',
              exclude: ['**/*.spec.ts'],
            },
            'projects/ui/tsconfig.spec.json': {
              extends: '../../tsconfig.json',
              include: ['**/*.spec.ts'],
            },
          },
          changed: ['projects/ui/src/button.ts', 'projects/ui/src/button.spec.ts'],
        },
        project: 'projects/ui/tsconfig.lib.json',
      },
      {
        setup: 'one of two Nx libraries',
        change: { head: NX, changed: ['libs/a/src/a.ts'] },
        project: 'libs/a/tsconfig.lib.json',
      },
      {
        setup: 'only options',
        change: { head: { 'tsconfig.json': OPTIONS }, changed: ['src/a.ts', 'lib/b.ts'] },
        project: 'tsconfig.json',
      },
    ];

    it.each(SETUPS)('chooses the expected one for $setup', async ({ change, project }) => {
      expect(await chosen(change)).toBe(project);
    });

    it('gives both Nx libraries when both changed, and not the config they extend', async () => {
      const changed = ['libs/a/src/a.ts', 'libs/b/src/b.ts', 'libs/b/src/c.ts'];

      expect(await choose({ head: NX, changed })).toEqual({
        projects: [
          { project: 'libs/b/tsconfig.lib.json', changedFiles: 2, heldFiles: 2 },
          { project: 'libs/a/tsconfig.lib.json', changedFiles: 1, heldFiles: 1 },
        ],
        totalFiles: 3,
      });
    });

    it('asks at once, without following imports, when the files are in more than eight projects', async () => {
      const packages = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
      const appWith = (names: string[]): Change => ({
        head: {
          'tsconfig.json': { files: ['app.ts'] },
          'app.ts': names.map((name) => `import './${name}/x.js';\n`).join(''),
          ...Object.fromEntries(names.map((name) => [`${name}/tsconfig.json`, { include: ['.'] }])),
        },
        changed: names.map((name) => `${name}/x.ts`),
      });

      expect((await choose(appWith(packages))).projects).toHaveLength(9);
      expect(await chosen(appWith(packages.slice(1)))).toBe('tsconfig.json');
    });

    it('asks for more than eight projects also when an import walk for another file passed them all', async () => {
      const packages = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
      const head = {
        'tsconfig.json': { files: ['app.ts'] },
        'app.ts': packages.map((name) => `import './${name}/x.js';\n`).join(''),
        ...Object.fromEntries(
          packages.map((name) => [`${name}/tsconfig.json`, { include: ['.'] }]),
        ),
      };
      const changed = [...packages.map((name) => `${name}/x.ts`), 'scripts/tool.ts'];

      expect((await choose({ head, changed })).projects).toHaveLength(9);
    });

    it('never takes a base config that only leaves files out, also when nothing it reads extends it', async () => {
      const alone = await refusal({ head: NX, changed: ['tools/x.ts'] });
      const withLibrary = await choose({ head: NX, changed: ['tools/x.ts', 'libs/a/src/a.ts'] });

      expect(alone).toContain('is not in a project');
      expect(withLibrary.projects.map(({ project }) => project)).toEqual([
        'libs/a/tsconfig.lib.json',
      ]);
    });

    it('never takes a config of options with another name than tsconfig.json', async () => {
      const head = { 'tsconfig.base.json': OPTIONS };

      expect(await refusal({ head, changed: ['src/a.ts'] })).toContain('--project <path>');
    });
  });

  describe('of several projects that hold all changed files', () => {
    const ORDERED: { rule: string; head: Tree; changed: string[]; project: string }[] = [
      {
        rule: 'the one in the nearest folder',
        head: {
          'tsconfig.json': { include: ['**/*'] },
          'packages/a/tsconfig.z.json': { include: ['src'] },
        },
        changed: ['packages/a/src/a.ts', 'packages/a/src/b.ts'],
        project: 'packages/a/tsconfig.z.json',
      },
      {
        rule: 'the one in fewer folders, of two equally near',
        head: {
          'tsconfig.json': {
            files: [],
            references: [{ path: './apps/a/web' }, { path: './tools' }],
          },
          'apps/a/web/tsconfig.json': { include: ['../../../shared'] },
          'tools/tsconfig.json': { include: ['../shared'] },
        },
        changed: ['shared/a.ts'],
        project: 'tools/tsconfig.json',
      },
      {
        rule: 'the one that lists no tests',
        head: {
          'tsconfig.json': { include: ['src'] },
          'tsconfig.product.json': { include: ['src'], exclude: ['**/*.test.ts'] },
          'src/a.test.ts': CODE,
        },
        changed: ['src/a.ts'],
        project: 'tsconfig.product.json',
      },
      {
        rule: 'the one called tsconfig.json',
        head: { 'tsconfig.json': { include: ['src'] }, 'tsconfig.app.json': { include: ['src'] } },
        changed: ['src/a.ts'],
        project: 'tsconfig.json',
      },
      {
        rule: 'the first by path',
        head: { 'tsconfig.b.json': { include: ['src'] }, 'tsconfig.a.json': { include: ['src'] } },
        changed: ['src/a.ts'],
        project: 'tsconfig.a.json',
      },
    ];

    it.each(ORDERED)('takes $rule', async ({ head, changed, project }) => {
      expect(await chosen({ head, changed })).toBe(project);
    });

    it('takes, for each file, one that lists it before a nearer one that only reaches it', async () => {
      const head = {
        'tsconfig.json': { include: ['packages/a/src'] },
        'packages/a/tsconfig.json': { files: ['main.ts'] },
        'packages/a/main.ts': "import './src/a.js';\n",
        'packages/b/tsconfig.json': { include: ['src'] },
      };
      const changed = ['packages/a/src/a.ts', 'packages/b/src/b.ts'];

      expect(counts(await choose({ head, changed }))).toEqual({
        'packages/b/tsconfig.json': 1,
        'tsconfig.json': 1,
      });
    });

    it('gives the same choice whatever the order of the files and of their folders', async () => {
      const changes: Change[] = [
        ...ORDERED.map(({ head, changed }) => ({ head, changed })),
        { head: NX, changed: ['libs/a/src/a.ts', 'libs/b/src/b.ts'] },
        { head: VITE, changed: ['src/b.ts', 'src/a.ts'] },
      ];

      for (const change of changes) {
        expect(await choose(change, 'reversed')).toEqual(await choose(change));
      }
    });
  });

  it('fails when a folder above the changed code can not be read', async () => {
    listing.refused = '/h/app';

    const head = { 'tsconfig.json': { include: ['**/*'] }, 'app/tsconfig.json': OPTIONS };

    expect(await refusal({ head, changed: ['app/a.ts'] })).toContain('EACCES');
  });

  describe('stops, with --project as the way out', () => {
    it('when no code changed', async () => {
      const head = { 'tsconfig.json': OPTIONS, 'README.md': '', 'eslint.config.js': '' };
      const message = await refusal({ head, changed: ['README.md', 'eslint.config.js'] });

      expect(message).toMatch(/^no TypeScript or JavaScript code changed/);
      expect(message).toContain('--project <path>');
    });

    it('when only configs of tools or generated files changed, which it says', async () => {
      const head = { 'tsconfig.json': OPTIONS };

      expect(await refusal({ head, changed: ['vite.config.ts', 'src/api.gen.ts'] })).toMatch(
        /^no TypeScript or JavaScript code changed apart from configs of tools and generated files, /,
      );
      expect(await refusal({ head, changed: ['README.md'] })).toMatch(
        /^no TypeScript or JavaScript code changed, /,
      );
    });

    it('when the changed code is in no project', async () => {
      const head = { 'app/tsconfig.json': { include: ['src'] } };
      const message = await refusal({ head, changed: ['scripts/a.ts', 'app/tool.ts'] });

      expect(message).toMatch(/^none of the 2 changed code files is in a project/);
      expect(message).toContain('--project <path>');
    });

    it('when it is only in projects that can’t be opened, with the reason for each', async () => {
      const base = { 'a/src/a.ts': CODE, 'b/src/b.ts': CODE };
      const composite = { include: ['src'], references: [{ path: '../c' }] };
      const head = { 'a/tsconfig.json': composite, 'b/tsconfig.json': { include: ['src'] } };
      const message = await refusal({ base, head, changed: ['a/src/a.ts', 'b/src/b.ts'] });

      expect(message).toContain('a/tsconfig.json (it has project references)');
      expect(message).toContain('b/tsconfig.json (it is not there in base)');
      expect(message).toContain('--project <path>');
    });
  });

  it('stops with the reason of its signal', async () => {
    const reason = new Error('stopped');

    await expect(
      chooseProject({
        files: [fileDiff('a.ts', FileDiffStatus.modified)],
        revisions: { repoRoot: '/r', basePath: '/b', headPath: '/h' },
        signal: AbortSignal.abort(reason),
      }),
    ).rejects.toBe(reason);
  });
});
