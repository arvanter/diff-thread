import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getUnifiedDiff, resolveRevisions } from '@diffthread/vcs-git';
import { parseDiff } from '../src/pipeline/index.js';
import type { FileDiff } from '../src/types/index.js';
import { buildFixtureRepo, type FixtureRepoOptions } from './helpers/build-fixture-repo.js';

const fixturesRoot = fileURLToPath(new URL('../../../fixtures', import.meta.url));

async function parseFixture(name: string, options: FixtureRepoOptions = {}): Promise<FileDiff[]> {
  const repo = await buildFixtureRepo(join(fixturesRoot, name), options);

  try {
    const revisions = await resolveRevisions({
      repoRoot: repo.repoRoot,
      baseRef: repo.baseRef,
      headRef: repo.headRef,
    });

    try {
      return parseDiff({ repoId: 'fixture', rawDiff: await getUnifiedDiff(revisions) });
    } finally {
      await revisions.cleanup();
    }
  } finally {
    await repo.cleanup();
  }
}

function summarize(files: FileDiff[]): [string, string, string, boolean, number][] {
  return files.map((f) => [f.status, f.oldPath, f.newPath, f.binary, f.hunks.length]);
}

describe('parseDiff on real fixture repos', { timeout: 120_000 }, () => {
  it('simple-call-chain: one modified src/c.ts with the exact hunk', async () => {
    expect(await parseFixture('simple-call-chain')).toEqual([
      {
        repoId: 'fixture',
        oldPath: 'src/c.ts',
        newPath: 'src/c.ts',
        status: 'modified',
        binary: false,
        hunks: [
          {
            repoId: 'fixture',
            filePath: 'src/c.ts',
            oldStart: 1,
            oldLines: 3,
            newStart: 1,
            newLines: 4,
            lines: [
              ' export function c(): number {',
              '-  return 1;',
              '+  // Fixed: was returning a hardcoded 1 instead of the correct base value.',
              '+  return 2;',
              ' }',
            ],
            oldNoNewlineAtEnd: false,
            newNoNewlineAtEnd: false,
          },
        ],
      },
    ]);
  });

  it.each([
    [
      'changed-interface',
      [
        ['modified', 'src/distance.ts', 'src/distance.ts', false, 1],
        ['modified', 'src/draw.ts', 'src/draw.ts', false, 1],
        ['modified', 'src/point.ts', 'src/point.ts', false, 1],
      ],
    ],
    ['cycle', [['modified', 'src/render.ts', 'src/render.ts', false, 1]]],
    [
      'dependency-injection',
      [['modified', 'src/order-service.ts', 'src/order-service.ts', false, 1]],
    ],
    [
      'mechanical-only',
      [
        ['modified', '.prettierrc', '.prettierrc', false, 1],
        ['modified', 'Models/Order.Designer.cs', 'Models/Order.Designer.cs', false, 1],
        ['modified', 'README.md', 'README.md', false, 1],
        ['modified', 'index.html', 'index.html', false, 1],
        ['modified', 'logo.png', 'logo.png', true, 0],
        ['modified', 'package-lock.json', 'package-lock.json', false, 1],
        ['modified', 'package.json', 'package.json', false, 1],
        ['modified', 'scripts/tool.ts', 'scripts/tool.ts', false, 1],
        ['modified', 'src/api.generated.ts', 'src/api.generated.ts', false, 1],
        ['modified', 'src/assets/i18n/en.json', 'src/assets/i18n/en.json', false, 1],
        ['added', 'src/empty.ts', 'src/empty.ts', false, 0],
        ['modified', 'src/greet.ts', 'src/greet.ts', false, 1],
        ['modified', 'src/index.ts', 'src/index.ts', false, 1],
        ['modified', 'tsconfig.json', 'tsconfig.json', false, 1],
      ],
    ],
    [
      'shared-helper',
      [
        ['modified', 'src/calculate-total.ts', 'src/calculate-total.ts', false, 1],
        ['modified', 'src/handle-order.ts', 'src/handle-order.ts', false, 1],
        ['modified', 'src/handle-refund.ts', 'src/handle-refund.ts', false, 1],
      ],
    ],
  ])('%s: the expected files and hunk counts', async (name, expected) => {
    expect(summarize(await parseFixture(name))).toEqual(expected);
  });

  it('file-lifecycle: added, renamed with edits, deleted and pure-renamed, in code-point order', async () => {
    const files = await parseFixture('file-lifecycle');

    expect(summarize(files)).toEqual([
      ['added', 'src/extra b/added.ts', 'src/extra b/added.ts', false, 1],
      ['renamed', 'src/format.ts', 'src/formatting.ts', false, 1],
      ['deleted', 'src/legacy.ts', 'src/legacy.ts', false, 1],
      ['renamed', 'src/old-name.ts', 'src/new-name.ts', false, 0],
    ]);
    expect(files[1]?.hunks[0]).toMatchObject({
      filePath: 'src/formatting.ts',
      oldStart: 7,
      oldLines: 5,
      newStart: 7,
      newLines: 5,
    });
  });

  it.each(['simple-call-chain', 'file-lifecycle'])(
    '%s: a repo built with core.autocrlf=true parses identically, with no CR in any line',
    async (name) => {
      const plain = await parseFixture(name);
      const autocrlf = await parseFixture(name, { autocrlf: true });

      expect(autocrlf).toEqual(plain);
      expect(autocrlf.flatMap((f) => f.hunks.flatMap((h) => h.lines))).not.toContainEqual(
        expect.stringContaining('\r'),
      );
    },
  );
});
