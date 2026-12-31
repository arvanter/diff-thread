import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveRevisions } from '@diffthread/vcs-git';
import { Project, ts, type ResolutionHost } from 'ts-morph';
import { loadProjects, type LoadedProjects, type LoadedSide } from '../src/pipeline/index.js';
import {
  createCheckoutResolution,
  isInsideRoots,
  toCheckout,
} from '../src/pipeline/checkout-resolution.js';
import { loadInChunks } from '../src/pipeline/load-in-chunks.js';
import type { ResolvedRevisions } from '../src/types/index.js';
import { compareCodePoints, slashed } from '../src/util/index.js';
import {
  buildFixtureRepo,
  type FixtureRepo,
  type FixtureRepoOptions,
} from './helpers/build-fixture-repo.js';

const fixturesRoot = fileURLToPath(new URL('../../../fixtures', import.meta.url));

const FULL_INSTALL: FixtureRepoOptions = {
  installed: 'installed',
  links: { '@acme/shared': 'packages/shared' },
};

interface PackageImportRun {
  revisions: ResolvedRevisions;
  load: (project?: string) => Promise<LoadedProjects>;
}

interface PackageImportOptions extends FixtureRepoOptions {
  uninstall?: string[];
  prepare?: (repoRoot: string) => Promise<void>;
}

async function withPackageImport(
  options: PackageImportOptions,
  run: (context: PackageImportRun) => Promise<void>,
): Promise<void> {
  const repo = await buildFixtureRepo(join(fixturesRoot, 'package-import'), options);

  try {
    for (const name of options.uninstall ?? []) {
      await rm(join(repo.repoRoot, 'node_modules', name), { recursive: true, force: true });
    }

    await options.prepare?.(repo.repoRoot);

    const revisions = await resolveRevisions({
      repoRoot: repo.repoRoot,
      baseRef: repo.baseRef,
      headRef: repo.headRef,
    });

    try {
      await run({
        revisions,
        load: (project) =>
          loadProjects({ revisions, ...(project !== undefined ? { project } : {}) }),
      });
    } finally {
      await revisions.cleanup();
    }
  } finally {
    await repo.cleanup();
  }
}

function resolvedImport(side: LoadedSide, file: string, specifier: string): string | undefined {
  const sourceFile = side.project
    .getSourceFiles()
    .find((candidate) => candidate.getFilePath().endsWith(`/${file}`));

  return sourceFile
    ?.getImportDeclarations()
    .find((declaration) => declaration.getModuleSpecifierValue() === specifier)
    ?.getModuleSpecifierSourceFile()
    ?.getFilePath();
}

describe('loadProjects: choosing the tsconfig', { timeout: 120_000 }, () => {
  let repo: FixtureRepo;
  let revisions: ResolvedRevisions;

  beforeAll(async () => {
    repo = await buildFixtureRepo(join(fixturesRoot, 'project-flag'));
    revisions = await resolveRevisions({
      repoRoot: repo.repoRoot,
      baseRef: repo.baseRef,
      headRef: repo.headRef,
    });
  });

  afterAll(async () => {
    await revisions.cleanup();
    await repo.cleanup();
  });

  it('without a project, needs a root tsconfig.json and suggests --project', async () => {
    await expect(loadProjects({ revisions })).rejects.toThrow(
      /tsconfig\.json.*not found.*--project/s,
    );
  });

  it('loads the chosen tsconfig and reports its repo-relative path', async () => {
    const loaded = await loadProjects({ revisions, project: 'apps/web/tsconfig.app.json' });

    expect(loaded.project).toBe('apps/web/tsconfig.app.json');
  });

  it.each(['apps\\web\\tsconfig.app.json', './apps/web/tsconfig.app.json'])(
    'normalises %s to the same project path',
    async (project) => {
      const loaded = await loadProjects({ revisions, project });

      expect(loaded.project).toBe('apps/web/tsconfig.app.json');
    },
  );

  it('names the side a tsconfig is missing from, without suggesting --project', async () => {
    const result = loadProjects({ revisions, project: 'apps/admin/tsconfig.json' });

    await expect(result).rejects.toThrow(/apps\/admin\/tsconfig\.json.*not found in base/s);
    await expect(result).rejects.not.toThrow(/--project/);
  });

  it.each([
    '',
    '/abs/tsconfig.json',
    'C:/abs/tsconfig.json',
    '../tsconfig.json',
    'apps/../../x.json',
  ])('rejects %j: the path must be relative to the repository root', async (project) => {
    await expect(loadProjects({ revisions, project })).rejects.toThrow(
      /relative to the repository root/,
    );
  });

  it('rejects a references-only solution config with its own message', async () => {
    const result = loadProjects({ revisions, project: 'apps/tsconfig.solution.json' });

    await expect(result).rejects.toThrow(/project references are not supported/);
    await expect(result).rejects.toThrow(/--project/);
  });

  it('loads a config using options added after TypeScript 5.5', async () => {
    const loaded = await loadProjects({ revisions, project: 'apps/tsconfig.modern.json' });

    expect(loaded.project).toBe('apps/tsconfig.modern.json');

    for (const side of [loaded.base, loaded.head]) {
      const options = side.project.getCompilerOptions();

      expect(options.module).toBe(ts.ModuleKind.Node20);
      expect(options.target).toBe(ts.ScriptTarget.ES2024);
    }
  });

  it('rejects a config that matches no files, naming it', async () => {
    await expect(loadProjects({ revisions, project: 'apps/tsconfig.empty.json' })).rejects.toThrow(
      /apps\/tsconfig\.empty\.json.*no input files/s,
    );
  });

  it('reports other config errors without temporary paths', async () => {
    const result = loadProjects({ revisions, project: 'apps/tsconfig.broken.json' });

    await expect(result).rejects.toThrow(/apps\/tsconfig\.broken\.json.*--target/s);

    const message = await result.then(
      () => '',
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );

    expect(message).not.toContain(revisions.basePath);
    expect(message).not.toContain(revisions.basePath.replace(/\\/g, '/'));
  });

  it('keeps temporary folders out of an error about a file above the repository', async () => {
    const message = await loadProjects({ revisions, project: 'apps/tsconfig.outside.json' }).then(
      () => '',
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );
    const temp = dirname(revisions.basePath);

    expect(message).toMatch(/apps\/tsconfig\.outside\.json.*outside\.json/s);
    expect(message.toLowerCase()).not.toContain(temp.toLowerCase());
    expect(message.toLowerCase()).not.toContain(temp.replace(/\\/g, '/').toLowerCase());
  });

  it('asks for the tsconfig file itself when given a directory', async () => {
    await expect(loadProjects({ revisions, project: 'apps/web' })).rejects.toThrow(
      /apps\/web is a directory in base: pass the tsconfig file itself/,
    );
  });

  it('lists the project files sorted, repo-relative, without node_modules', async () => {
    const loaded = await loadProjects({ revisions, project: 'apps/web/tsconfig.app.json' });
    const files = loaded.head.projectFiles;

    expect(files.length).toBeGreaterThan(0);
    expect(files).toEqual([...files].sort(compareCodePoints));
    expect(files.every((file) => !file.startsWith('/') && !/^[a-zA-Z]:/.test(file))).toBe(true);
    expect(files.every((file) => !file.includes('\\'))).toBe(true);
    expect(files.some((file) => file.split('/').includes('node_modules'))).toBe(false);
  });

  it('matches the path case exactly on every OS', async () => {
    await expect(
      loadProjects({ revisions, project: 'apps/web/TSConfig.app.json' }),
    ).rejects.toThrow(/apps\/web\/TSConfig\.app\.json.*not found in base/s);
  });
});

describe(
  'loadProjects: reading the tsconfig with packages from the checkout',
  { timeout: 120_000 },
  () => {
    it('applies an extends array that ends in an installed package config', async () => {
      await withPackageImport(FULL_INSTALL, async ({ load }) => {
        const loaded = await load();

        for (const side of [loaded.base, loaded.head]) {
          const options = side.project.getCompilerOptions();

          expect(options.noImplicitReturns).toBe(true);
          expect(options.strict).toBe(true);
        }
      });
    });

    it('loads the types package named in the tsconfig from the checkout', async () => {
      await withPackageImport(FULL_INSTALL, async ({ load }) => {
        const loaded = await load();
        const files = loaded.head.project
          .getProgram()
          .compilerObject.getSourceFiles()
          .map((file) => file.fileName);

        expect(
          files.some((file) => file.endsWith('/node_modules/@types/fake-types/index.d.ts')),
        ).toBe(true);
      });
    });

    it('asks for an install when the extends package is missing and nothing is installed', async () => {
      await withPackageImport({}, async ({ load }) => {
        await expect(load()).rejects.toThrow(/dependencies are not installed in your checkout/);
      });
    });

    it('treats a node_modules holding only dot-entries as not installed', async () => {
      const prepare = async (repoRoot: string): Promise<void> => {
        await mkdir(join(repoRoot, 'node_modules', '.cache'), { recursive: true });
      };

      await withPackageImport({ prepare }, async ({ load }) => {
        await expect(load()).rejects.toThrow(/dependencies are not installed in your checkout/);
      });
    });

    it('names an extends package missing from an otherwise installed checkout', async () => {
      await withPackageImport(
        { ...FULL_INSTALL, uninstall: ['fake-tsconfig'] },
        async ({ load }) => {
          await expect(load()).rejects.toThrow(
            /extends package `fake-tsconfig` is not installed in your checkout/,
          );
        },
      );
    });
  },
);

describe('loadProjects: resolving imports', { timeout: 120_000 }, () => {
  it('resolves an installed package from the checkout on both sides', async () => {
    await withPackageImport(FULL_INSTALL, async ({ revisions, load }) => {
      const loaded = await load();
      const expected = `${slashed(revisions.repoRoot)}/node_modules/fake-lib/index.d.ts`;

      expect(resolvedImport(loaded.base, 'src/main.ts', 'fake-lib')).toBe(expected);
      expect(resolvedImport(loaded.head, 'src/main.ts', 'fake-lib')).toBe(expected);
    });
  });

  it('resolves a baseUrl import inside the worktree, not the checkout', async () => {
    await withPackageImport(FULL_INSTALL, async ({ revisions, load }) => {
      const loaded = await load();

      expect(resolvedImport(loaded.head, 'src/main.ts', 'src/util/helper')).toBe(
        `${slashed(revisions.headPath)}/src/util/helper.ts`,
      );
    });
  });

  it('leaves a package linked to source outside node_modules unresolved', async () => {
    await withPackageImport(FULL_INSTALL, async ({ load }) => {
      const loaded = await load();

      expect(resolvedImport(loaded.head, 'src/main.ts', '@acme/shared')).toBeUndefined();
    });
  });

  it('never takes a paths alias target from the checkout source', async () => {
    const prepare = async (repoRoot: string): Promise<void> => {
      const dir = join(repoRoot, 'src', 'missing');

      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'index.d.ts'), 'export declare const missing: string;\n');
    };

    await withPackageImport({ ...FULL_INSTALL, prepare }, async ({ load }) => {
      const loaded = await load();

      expect(resolvedImport(loaded.head, 'src/main.ts', '@app/missing')).toBeUndefined();
      expect(loaded.warnings).toContain(
        'path alias `@app/missing` did not resolve inside the repository (base and head)',
      );
    });
  });

  const programFiles = (side: LoadedSide): string[] =>
    side.project
      .getProgram()
      .compilerObject.getSourceFiles()
      .map((file) => file.fileName);

  it('never loads checkout source through an installed package', async () => {
    await withPackageImport(FULL_INSTALL, async ({ load }) => {
      const loaded = await load();

      expect(programFiles(loaded.head).filter((f) => f.includes('/packages/shared/'))).toEqual([]);
    });
  });

  it('never loads checkout source through a link kept by preserveSymlinks', async () => {
    await withPackageImport(FULL_INSTALL, async ({ load }) => {
      const loaded = await load('tsconfig.preserve-symlinks.json');

      expect(programFiles(loaded.head).filter((f) => f.includes('/@acme/shared/'))).toEqual([]);
      expect(loaded.warnings).toContain(
        'package import `@acme/shared` resolves to source outside node_modules; not analysed (base and head)',
      );
    });
  });

  it('leaves a wrong-case import unresolved on every OS, loading the file once', async () => {
    await withPackageImport(FULL_INSTALL, async ({ load }) => {
      const loaded = await load('tsconfig.wrong-case.json');

      expect(resolvedImport(loaded.head, 'case/index.ts', '../src/util/Helper')).toBeUndefined();
      expect(loaded.head.projectFiles).toEqual(['case/index.ts', 'src/util/helper.ts']);
    });
  });

  const moveAbove =
    (name: string) =>
    async (repoRoot: string): Promise<void> => {
      const above = join(dirname(repoRoot), 'node_modules');

      await mkdir(dirname(join(above, name)), { recursive: true });
      await rename(join(repoRoot, 'node_modules', name), join(above, name));
    };

  it('falls back to installed packages when a paths pattern finds nothing', async () => {
    await withPackageImport(FULL_INSTALL, async ({ revisions, load }) => {
      const loaded = await load('tsconfig.paths-to-packages.json');

      expect(resolvedImport(loaded.head, 'src/main.ts', 'fake-lib')).toBe(
        `${slashed(revisions.repoRoot)}/node_modules/fake-lib/index.d.ts`,
      );
      expect(loaded.warnings).toEqual([
        'package import `@acme/shared` resolves to source outside node_modules; not analysed (base and head)',
        'path alias `@app/missing` did not resolve inside the repository (base and head)',
      ]);
    });
  });

  it('treats a package above the checkout root exactly like a missing one', async () => {
    await withPackageImport(
      { ...FULL_INSTALL, prepare: moveAbove('fake-lib') },
      async ({ load }) => {
        const loaded = await load();

        expect(resolvedImport(loaded.head, 'src/main.ts', 'fake-lib')).toBeUndefined();
        expect(loaded.warnings).toContain(
          'package import `fake-lib` did not resolve from the checkout (base and head)',
        );
      },
    );
  });

  it('never uses a package next to the temporary checkouts', async () => {
    await withPackageImport(
      { ...FULL_INSTALL, uninstall: ['fake-lib'] },
      async ({ revisions, load }) => {
        const beside = join(dirname(revisions.headPath), 'node_modules', 'fake-lib');

        await mkdir(beside, { recursive: true });
        await writeFile(join(beside, 'index.d.ts'), 'export declare const fake: string;\n');

        const loaded = await load();

        expect(resolvedImport(loaded.head, 'src/main.ts', 'fake-lib')).toBeUndefined();
        expect(loaded.warnings).toContain(
          'package import `fake-lib` did not resolve from the checkout (base and head)',
        );
      },
    );
  });

  it('treats an extends package above the checkout root like a missing one', async () => {
    await withPackageImport(
      { ...FULL_INSTALL, prepare: moveAbove('fake-tsconfig') },
      async ({ load }) => {
        await expect(load()).rejects.toThrow(
          /extends package `fake-tsconfig` is not installed in your checkout/,
        );
      },
    );
  });

  it('resolves a dual-format package by the module format of each importing file', async () => {
    await withPackageImport(FULL_INSTALL, async ({ revisions, load }) => {
      const loaded = await load();
      const dualLib = `${slashed(revisions.repoRoot)}/node_modules/dual-lib`;

      expect(resolvedImport(loaded.head, 'src/main.ts', 'dual-lib')).toBe(`${dualLib}/index.d.cts`);
      expect(resolvedImport(loaded.head, 'src/esm/entry.ts', 'dual-lib')).toBe(
        `${dualLib}/index.d.mts`,
      );
    });
  });
});

describe('loadProjects: resolving imports under bundler', { timeout: 120_000 }, () => {
  it('loads a bundler config and gives a dual-format package its import types', async () => {
    await withPackageImport(FULL_INSTALL, async ({ revisions, load }) => {
      const loaded = await load('tsconfig.bundler.json');
      const dualLib = `${slashed(revisions.repoRoot)}/node_modules/dual-lib`;

      for (const side of [loaded.base, loaded.head]) {
        expect(resolvedImport(side, 'src/main.ts', 'dual-lib')).toBe(`${dualLib}/index.d.mts`);
        expect(resolvedImport(side, 'src/esm/entry.ts', 'dual-lib')).toBe(`${dualLib}/index.d.mts`);
      }
    });
  });

  it('types installed files as tsc does: require only under "type": "commonjs"', async () => {
    await withPackageImport(FULL_INSTALL, async ({ load }) => {
      const loaded = await load('tsconfig.bundler.json');

      for (const side of [loaded.base, loaded.head]) {
        const messages = side.project
          .getPreEmitDiagnostics()
          .filter((d) => d.getSourceFile()?.getFilePath().includes('/bundler/') === true)
          .map((d) => {
            const message = d.getMessageText();

            return typeof message === 'string' ? message : message.getMessageText();
          });

        expect(side.projectFiles).toEqual(
          expect.arrayContaining(['bundler/augmented.ts', 'bundler/typed.ts']),
        );
        expect(messages).toEqual([]);
      }
    });
  });

  it('gives each import the mode tsc 5.9 gives it in a CommonJS file', async () => {
    await withPackageImport(FULL_INSTALL, async ({ revisions }) => {
      const walk = (module: ts.ModuleKind, path: string[]): string[] => {
        const resolution = createCheckoutResolution({
          side: 'head',
          project: 'tsconfig.bundler.json',
          root: slashed(revisions.headPath),
          checkout: slashed(revisions.repoRoot),
        });
        const project = new Project({
          compilerOptions: { module, moduleResolution: ts.ModuleResolutionKind.Bundler },
          resolutionHost: resolution.factory,
        });

        return resolution.dependenciesOf(project.addSourceFileAtPath(join(...path)).compilerNode);
      };

      const installed = (...path: string[]): string[] => [
        revisions.repoRoot,
        'node_modules',
        ...path,
      ];
      const inRepo = (...path: string[]): string[] => [revisions.headPath, ...path];
      const dualLib = `${slashed(revisions.repoRoot)}/node_modules/dual-lib`;
      const esnext = ts.ModuleKind.ESNext;

      expect(walk(esnext, installed('refs-cjs', 'nested', 'index.d.ts'))).toEqual([
        `${dualLib}/index.d.cts`,
      ]);
      expect(walk(esnext, installed('refs-cjs', 'override.d.ts'))).toEqual([
        `${dualLib}/index.d.mts`,
      ]);
      expect(walk(esnext, installed('lenient-cjs', 'index.d.ts'))).toEqual([
        `${dualLib}/index.d.cts`,
      ]);
      expect(walk(esnext, inRepo('cjs', 'legacy.cts'))).toEqual([`${dualLib}/index.d.cts`]);
      expect(walk(esnext, inRepo('cjs', 'later.cts'))).toEqual([`${dualLib}/index.d.cts`]);
      expect(walk(ts.ModuleKind.Preserve, inRepo('cjs', 'later.cts'))).toEqual([
        `${dualLib}/index.d.mts`,
      ]);
    });
  });

  it('picks the same files in the walk before the program exists', async () => {
    await withPackageImport(FULL_INSTALL, async ({ revisions }) => {
      const resolution = createCheckoutResolution({
        side: 'head',
        project: 'tsconfig.bundler.json',
        root: slashed(revisions.headPath),
        checkout: slashed(revisions.repoRoot),
      });
      const project = new Project({
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          moduleResolution: ts.ModuleResolutionKind.Bundler,
        },
        resolutionHost: resolution.factory,
      });
      const dependencies = (name: string): string[] =>
        resolution.dependenciesOf(
          project.addSourceFileAtPath(join(revisions.repoRoot, 'node_modules', name, 'index.d.ts'))
            .compilerNode,
        );
      const dualLib = `${slashed(revisions.repoRoot)}/node_modules/dual-lib`;

      expect(dependencies('augments-dual')).toEqual([`${dualLib}/index.d.mts`]);
      expect(dependencies('cjs-typed')).toEqual([`${dualLib}/index.d.cts`]);
    });
  });

  it('works out a file format again when the program asks with other options', async () => {
    await withPackageImport(FULL_INSTALL, async ({ revisions }) => {
      const resolution = createCheckoutResolution({
        side: 'head',
        project: 'tsconfig.json',
        root: slashed(revisions.headPath),
        checkout: slashed(revisions.repoRoot),
      });
      let host: ResolutionHost | undefined;
      const project = new Project({
        compilerOptions: {
          module: ts.ModuleKind.NodeNext,
          moduleResolution: ts.ModuleResolutionKind.NodeNext,
        },
        resolutionHost: (projectHost, getOptions) => {
          host = resolution.factory(projectHost, getOptions);

          return host;
        },
      });
      const file = join(revisions.repoRoot, 'node_modules', 'augments-dual', 'index.d.ts');
      const dualLib = `${slashed(revisions.repoRoot)}/node_modules/dual-lib`;

      expect(resolution.dependenciesOf(project.addSourceFileAtPath(file).compilerNode)).toEqual([
        `${dualLib}/index.d.cts`,
      ]);

      // eslint-disable-next-line @typescript-eslint/no-deprecated -- ts-morph offers only the legacy hook, so the test calls it as TypeScript does
      const underBundler = host?.resolveModuleNames?.(
        ['dual-lib'],
        slashed(file),
        undefined,
        undefined,
        {
          module: ts.ModuleKind.ESNext,
          moduleResolution: ts.ModuleResolutionKind.Bundler,
        },
      );

      expect(underBundler?.map((resolved) => resolved?.resolvedFileName)).toEqual([
        `${dualLib}/index.d.mts`,
      ]);
    });
  });

  it('resolves a type reference the same way in the walk and in the program', async () => {
    await withPackageImport(FULL_INSTALL, async ({ revisions }) => {
      const resolution = createCheckoutResolution({
        side: 'head',
        project: 'tsconfig.bundler.json',
        root: slashed(revisions.headPath),
        checkout: slashed(revisions.repoRoot),
      });
      let host: ResolutionHost | undefined;
      const options = {
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
      };
      const project = new Project({
        compilerOptions: options,
        resolutionHost: (projectHost, getOptions) => {
          host = resolution.factory(projectHost, getOptions);

          return host;
        },
      });
      const file = join(revisions.repoRoot, 'node_modules', 'refs-cjs', 'index.d.ts');
      const walked = resolution.dependenciesOf(project.addSourceFileAtPath(file).compilerNode);
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- ts-morph offers only the legacy hook, so the test calls it as TypeScript does
      const inProgram = host?.resolveTypeReferenceDirectives?.(
        ['dual-lib'],
        slashed(file),
        undefined,
        options,
        undefined,
      );
      const dualLib = `${slashed(revisions.repoRoot)}/node_modules/dual-lib`;

      expect(walked).toEqual([`${dualLib}/index.d.cts`]);
      expect(inProgram?.map((resolved) => resolved?.resolvedFileName)).toEqual([
        `${dualLib}/index.d.cts`,
      ]);
    });
  });
});

describe('loadProjects: loading in chunks', { timeout: 120_000 }, () => {
  it('rejects with the reason of an already-aborted signal before reading anything', async () => {
    const repo = await buildFixtureRepo(join(fixturesRoot, 'project-flag'));

    try {
      const revisions = await resolveRevisions({
        repoRoot: repo.repoRoot,
        baseRef: repo.baseRef,
        headRef: repo.headRef,
      });
      const controller = new AbortController();
      const reason = new Error('stopped');

      controller.abort(reason);

      try {
        await expect(
          loadProjects({ revisions, project: 'not-there.json', signal: controller.signal }),
        ).rejects.toBe(reason);
      } finally {
        await revisions.cleanup();
      }
    } finally {
      await repo.cleanup();
    }
  });

  it('passes the signal down to the chunked load of a real project', async () => {
    await withPackageImport(FULL_INSTALL, async ({ revisions }) => {
      const controller = new AbortController();
      const reason = new Error('stopped');
      const result = loadProjects({ revisions, signal: controller.signal });

      setImmediate(() => {
        controller.abort(reason);
      });

      await expect(result).rejects.toBe(reason);
    });
  });

  it('stops between chunks once the signal is aborted', async () => {
    const dir = join(fixturesRoot, 'project-flag', 'head', 'apps');
    const project = new Project({ compilerOptions: {} });
    const controller = new AbortController();
    const reason = new Error('stopped');
    const chunks: number[] = [];

    const result = loadInChunks(
      project,
      {
        seeds: [join(dir, 'web', 'src', 'main.ts'), join(dir, 'admin', 'src', 'index.ts')],
        dependenciesOf: () => [],
      },
      {
        chunkSize: 1,
        signal: controller.signal,
        onChunk: (parsed) => {
          chunks.push(parsed);
          controller.abort(reason);
        },
      },
    );

    await expect(result).rejects.toBe(reason);
    expect(chunks).toEqual([1]);
    expect(project.getSourceFiles()).toHaveLength(1);
  });

  it.each([
    { how: 'ends after the chunk in which its check is met', isDone: () => true, read: 1 },
    { how: 'reads all while its check is not met', isDone: () => false, read: 2 },
    { how: 'reads all without a check', isDone: undefined, read: 2 },
  ])('$how', async ({ isDone, read }) => {
    const dir = join(fixturesRoot, 'project-flag', 'head', 'apps');
    const project = new Project({ compilerOptions: {} });

    await loadInChunks(
      project,
      {
        seeds: [join(dir, 'web', 'src', 'main.ts'), join(dir, 'admin', 'src', 'index.ts')],
        dependenciesOf: () => [],
      },
      { chunkSize: 1, ...(isDone === undefined ? {} : { isDone }) },
    );

    expect(project.getSourceFiles()).toHaveLength(read);
  });

  it('pre-parses dependencies and type packages, never JavaScript or JSON', async () => {
    await withPackageImport(FULL_INSTALL, async ({ load }) => {
      const loaded = await load();
      const cached = loaded.head.project.getSourceFiles().map((file) => file.getFilePath());

      expect(cached.some((path) => path.endsWith('/node_modules/fake-lib/index.d.ts'))).toBe(true);
      expect(
        cached.some((path) => path.endsWith('/node_modules/@types/fake-types/index.d.ts')),
      ).toBe(true);
      expect(cached.filter((path) => !/\.(d\.)?[mc]?tsx?$/.test(path))).toEqual([]);
    });
  });

  it('gives the same files and diagnostics as a plain load', async () => {
    await withPackageImport(FULL_INSTALL, async ({ revisions, load }) => {
      const loaded = await load();
      const chunked = loaded.head.project;
      const plain = new Project({
        compilerOptions: chunked.getCompilerOptions(),
        resolutionHost: createCheckoutResolution({
          side: 'head',
          project: 'tsconfig.json',
          root: slashed(revisions.headPath),
          checkout: slashed(revisions.repoRoot),
        }).factory,
      });

      for (const file of loaded.head.projectFiles) {
        plain.addSourceFileAtPath(join(revisions.headPath, file));
      }

      const filesOf = (project: Project): string[] =>
        project
          .getProgram()
          .compilerObject.getSourceFiles()
          .map((file) => file.fileName)
          .sort(compareCodePoints);
      const diagnosticsOf = (project: Project): string[] =>
        project
          .getPreEmitDiagnostics()
          .map(
            (d) =>
              `${d.getSourceFile()?.getFilePath() ?? ''}:${String(d.getStart())}:${String(d.getCode())}`,
          )
          .sort(compareCodePoints);

      expect(filesOf(chunked)).toEqual(filesOf(plain));
      expect(diagnosticsOf(chunked)).toEqual(diagnosticsOf(plain));
    });
  });
});

describe('loadProjects: unresolved imports', { timeout: 120_000 }, () => {
  const UNRESOLVED_MODULE_CODES = new Set([2307, 2792, 7016, 2688]);

  it('warns about the linked package and the alias, and about nothing ambient', async () => {
    await withPackageImport(FULL_INSTALL, async ({ load }) => {
      const first = await load();
      const second = await load();

      expect(first.warnings).toEqual([
        'package import `@acme/shared` resolves to source outside node_modules; not analysed (base and head)',
        'path alias `@app/missing` did not resolve inside the repository (base and head)',
      ]);
      expect(second.warnings).toEqual(first.warnings);
    });
  });

  it('leaves only the deliberate gaps as unresolved-module errors, with ESM types for ESM', async () => {
    await withPackageImport(FULL_INSTALL, async ({ load }) => {
      const loaded = await load();

      for (const side of [loaded.base, loaded.head]) {
        const diagnostics = side.project.getPreEmitDiagnostics();
        const unresolved = diagnostics
          .filter((d) => UNRESOLVED_MODULE_CODES.has(d.getCode()))
          .map((d) => {
            const message = d.getMessageText();

            return typeof message === 'string' ? message : message.getMessageText();
          });

        expect(
          unresolved.filter((m) => !m.includes("'@acme/shared'") && !m.includes("'@app/missing'")),
        ).toEqual([]);
        expect(unresolved.some((m) => m.includes("'@acme/shared'"))).toBe(true);
        expect(unresolved.some((m) => m.includes("'@app/missing'"))).toBe(true);
        expect(
          diagnostics.filter((d) => d.getSourceFile()?.getFilePath().endsWith('/src/esm/entry.ts')),
        ).toEqual([]);
      }
    });
  });

  it('warns about a package missing from an otherwise installed checkout', async () => {
    await withPackageImport({ ...FULL_INSTALL, uninstall: ['fake-lib'] }, async ({ load }) => {
      const loaded = await load();

      expect(loaded.warnings).toContain(
        'package import `fake-lib` did not resolve from the checkout (base and head)',
      );
    });
  });

  it('warns about an import only the program build finds', async () => {
    await withPackageImport(FULL_INSTALL, async ({ load }) => {
      const loaded = await load('tsconfig.helpers.json');

      expect(loaded.warnings).toContain(
        'package import `tslib` did not resolve from the checkout (base and head)',
      );
    });
  });

  it('still warns about a missing package when a catch-all module is declared', async () => {
    await withPackageImport({ ...FULL_INSTALL, uninstall: ['fake-lib'] }, async ({ load }) => {
      const loaded = await load('tsconfig.catch-all.json');

      expect(loaded.warnings).toContain(
        'package import `fake-lib` did not resolve from the checkout (base and head)',
      );
    });
  });

  it('does not treat a require call in a TypeScript file as an import', async () => {
    await withPackageImport(FULL_INSTALL, async ({ load }) => {
      const loaded = await load();

      expect(loaded.warnings.filter((w) => w.includes('not-a-real-package'))).toEqual([]);
    });
  });

  it('warns about a missing tsconfig types package by its own name', async () => {
    await withPackageImport(
      { ...FULL_INSTALL, uninstall: ['@types/fake-types'] },
      async ({ load }) => {
        const loaded = await load();

        expect(loaded.warnings).toContain(
          'type package `fake-types` did not resolve from the checkout (base and head)',
        );
      },
    );
  });

  it('asks for an install when package imports fail and nothing is installed', async () => {
    await withPackageImport({}, async ({ load }) => {
      await expect(load('tsconfig.no-extends.json')).rejects.toThrow(
        /dependencies are not installed in your checkout.*`@acme\/shared`, `@app\/missing`, `dual-lib`, `fake-lib`/s,
      );
    });
  });

  it('warns, without the install error, when only an alias fails and nothing is installed', async () => {
    await withPackageImport({}, async ({ load }) => {
      const loaded = await load('tsconfig.alias-only.json');

      expect(loaded.warnings).toEqual([
        'path alias `@app/missing` did not resolve inside the repository (base and head)',
      ]);
    });
  });
});

describe('checkout paths', () => {
  const context = {
    side: 'head' as const,
    project: 'tsconfig.json',
    root: 'C:/Temp/head',
    checkout: 'D:/',
  };

  it('treats a checkout at a drive root as a root', () => {
    expect(isInsideRoots('D:/', context)).toBe(true);
    expect(isInsideRoots('D:/src/a.ts', context)).toBe(true);
    expect(isInsideRoots('E:/src/a.ts', context)).toBe(false);
  });

  it('maps a worktree node_modules path into a checkout at a drive root', () => {
    expect(toCheckout('C:/Temp/head/node_modules/x/index.d.ts', context)).toBe(
      'D:/node_modules/x/index.d.ts',
    );
  });
});
