import { describe, expect, it } from 'vitest';
import { Project, ts } from 'ts-morph';
import { createCheckoutResolution } from '../src/pipeline/checkout-resolution.js';
import { TargetSide } from '../src/pipeline/edge-targets.js';
import { headPaths } from '../src/pipeline/head-paths.js';
import type { LoadedProjects } from '../src/pipeline/load-projects.js';
import { Side } from '../src/pipeline/side.js';
import { importedSymbols } from '../src/pipeline/test-imports.js';
import { symbolIdToKey } from '../src/types/index.js';
import { mapFixture } from './helpers/map-fixture.js';

const FIXTURE_TIMEOUT = 120_000;

interface Inspected {
  imports: Record<string, string[]>;
  resolvedBefore: (string | undefined)[];
  resolvedAfter: (string | undefined)[];
  quietGaps: number;
  quietResolved: string | undefined;
}

const HEAD_TESTS = [
  'src/cart.test.ts',
  'test/barrel.spec.ts',
  'test/namespace.spec.ts',
  'test/alias.spec.ts',
  'test/dynamic.spec.ts',
  'src/format.test.ts',
  'src/helper.spec.ts',
  'src/missing.test.ts',
  'README.md',
];

function keysOf(projects: LoadedProjects, side: Side, path: string): string[] {
  const target =
    side === Side.head
      ? new TargetSide(projects.head, (file) => file)
      : new TargetSide(projects.base, headPaths([]));

  return importedSymbols(target, path, 'fixture').symbols.map(symbolIdToKey);
}

function resolvedImports(projects: LoadedProjects): (string | undefined)[] {
  const { root, resolvedImport } = projects.head;

  return [
    resolvedImport(`${root}/test/barrel.spec.ts`, '../src'),
    resolvedImport(`${root}/src/checkout.ts`, './cart'),
    resolvedImport(`${root}/src/cart.test.ts`, './cart'),
  ];
}

function quietResolution(root: string): { gaps: number; resolved: string | undefined } {
  const resolution = createCheckoutResolution({
    side: Side.head,
    project: 'tsconfig.json',
    root,
    checkout: root,
  });
  const project = new Project({
    compilerOptions: { module: ts.ModuleKind.CommonJS },
    resolutionHost: resolution.factory,
  });

  project.addSourceFileAtPath(`${root}/src/checkout.ts`);
  project.getProgram().compilerObject.getTypeChecker();

  const gapsBefore = resolution.gaps.length;
  const file = ts.createSourceFile(
    `${root}/test/x.spec.ts`,
    "import { a } from 'not-installed-anywhere';\nimport { total } from '../src/cart';",
    ts.ScriptTarget.Latest,
    true,
  );

  expect(resolution.resolveFrom(file, 'not-installed-anywhere')).toBeUndefined();

  return {
    gaps: resolution.gaps.length - gapsBefore,
    resolved: resolution.resolveFrom(file, '../src/cart')?.slice(root.length),
  };
}

let inspection: Promise<Inspected> | undefined;

function inspectOnce(): Promise<Inspected> {
  inspection ??= inspectFixture();

  return inspection;
}

async function inspectFixture(): Promise<Inspected> {
  const inspected: Inspected = {
    imports: {},
    resolvedBefore: [],
    resolvedAfter: [],
    quietGaps: -1,
    quietResolved: undefined,
  };

  await mapFixture('test-attachment', {
    inspect: (projects) => {
      inspected.resolvedBefore = resolvedImports(projects);

      for (const path of HEAD_TESTS) {
        inspected.imports[path] = keysOf(projects, Side.head, path);
      }

      inspected.imports['base:src/legacy.test.ts'] = keysOf(
        projects,
        Side.base,
        'src/legacy.test.ts',
      );
      inspected.resolvedAfter = resolvedImports(projects);

      const quiet = quietResolution(projects.head.root);

      inspected.quietGaps = quiet.gaps;
      inspected.quietResolved = quiet.resolved;
    },
  });

  return inspected;
}

describe('importedSymbols on the test-attachment fixture', { timeout: FIXTURE_TIMEOUT }, () => {
  it('names the repo symbols each test imports, in or outside the program, through barrels and aliases', async () => {
    const { imports } = await inspectOnce();

    expect(imports).toEqual({
      'src/cart.test.ts': ['fixture:src/cart.ts#Cart', 'fixture:src/cart.ts#total'],
      'test/barrel.spec.ts': ['fixture:src/cart.ts#total'],
      'test/namespace.spec.ts': ['fixture:src/cart.ts#Cart', 'fixture:src/cart.ts#total'],
      'test/alias.spec.ts': ['fixture:src/cart.ts#total'],
      'test/dynamic.spec.ts': [],
      'src/format.test.ts': ['fixture:src/format.ts#format'],
      'src/helper.spec.ts': ['fixture:src/cart.ts#total'],
      'src/missing.test.ts': [],
      'README.md': [],
      'base:src/legacy.test.ts': ['fixture:src/legacy.ts#legacy'],
    });
  });

  it('leaves the loader’s record of program imports unchanged and records nothing for other files', async () => {
    const { resolvedBefore, resolvedAfter } = await inspectOnce();

    expect(resolvedBefore[0]).toBeUndefined();
    expect(resolvedBefore[1]).toMatch(/\/src\/cart\.ts$/);
    expect(resolvedAfter).toEqual(resolvedBefore);
  });

  it('resolves from a file outside the program without recording a gap', async () => {
    const { quietGaps, quietResolved } = await inspectOnce();

    expect(quietGaps).toBe(0);
    expect(quietResolved).toBe('/src/cart.ts');
  });
});
