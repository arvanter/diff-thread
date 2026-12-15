import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveRevisions } from '@diffthread/vcs-git';
import { buildFixtureRepo } from './helpers/build-fixture-repo.js';

const fixturesRoot = fileURLToPath(new URL('../../../fixtures', import.meta.url));

describe('buildFixtureRepo', () => {
  it('builds a two-commit git repo from base/ and head/', async () => {
    const repo = await buildFixtureRepo(`${fixturesRoot}/simple-call-chain`);

    try {
      expect(repo.baseRef).not.toEqual(repo.headRef);
      expect(repo.baseRef).toMatch(/^[0-9a-f]{40}$/);
      expect(repo.headRef).toMatch(/^[0-9a-f]{40}$/);
    } finally {
      await repo.cleanup();
    }
  });
});

describe('buildFixtureRepo commit hashes', () => {
  it('gives the same fixture the same base and head hashes on every build', async () => {
    const first = await buildFixtureRepo(`${fixturesRoot}/simple-call-chain`);
    const second = await buildFixtureRepo(`${fixturesRoot}/simple-call-chain`);

    try {
      expect({ base: second.baseRef, head: second.headRef }).toEqual({
        base: first.baseRef,
        head: first.headRef,
      });
      expect({ base: first.baseRef, head: first.headRef }).toEqual({
        base: '57b275b512b87add1b602d780902528f37d74a86',
        head: '5a72e00b007716395334a1d5ba13b14736fb2705',
      });
    } finally {
      await first.cleanup();
      await second.cleanup();
    }
  });
});

describe('buildFixtureRepo installed-packages overlay', { timeout: 120_000 }, () => {
  let fixtureDir: string;

  async function put(relativePath: string, content: string): Promise<void> {
    const path = join(fixtureDir, relativePath);

    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
  }

  beforeEach(async () => {
    fixtureDir = await mkdtemp(join(tmpdir(), 'diffthread-overlay-fixture-'));
    await put('base/packages/shared/index.ts', 'export const shared = 1;\n');
    await put('head/packages/shared/index.ts', 'export const shared = 2;\n');
    await put('installed/fake-lib/package.json', '{ "name": "fake-lib", "types": "index.d.ts" }\n');
    await put('installed/fake-lib/index.d.ts', 'export declare const fake: number;\n');
  });

  afterEach(async () => {
    await rm(fixtureDir, { recursive: true, force: true });
  });

  it('copies the overlay to <repo>/node_modules as untracked files the adapter ignores', async () => {
    const repo = await buildFixtureRepo(fixtureDir, { installed: 'installed' });

    try {
      const installed = join(repo.repoRoot, 'node_modules', 'fake-lib', 'index.d.ts');

      expect(await readFile(installed, 'utf8')).toBe('export declare const fake: number;\n');

      const revisions = await resolveRevisions({
        repoRoot: repo.repoRoot,
        baseRef: repo.baseRef,
        headRef: repo.headRef,
      });

      try {
        expect(revisions.hasUncommittedChanges).toBe(false);
        expect(existsSync(join(revisions.headPath, 'node_modules'))).toBe(false);
      } finally {
        await revisions.cleanup();
      }
    } finally {
      await repo.cleanup();
    }
  });

  it('links a package in the overlay to source in the repo', async () => {
    const repo = await buildFixtureRepo(fixtureDir, {
      installed: 'installed',
      links: { '@acme/shared': 'packages/shared' },
    });

    try {
      const link = join(repo.repoRoot, 'node_modules', '@acme', 'shared');

      expect(realpathSync.native(link)).toBe(
        realpathSync.native(join(repo.repoRoot, 'packages', 'shared')),
      );
    } finally {
      await repo.cleanup();
    }
  });

  it('places the overlay one level above the repo when asked', async () => {
    const repo = await buildFixtureRepo(fixtureDir, {
      installed: 'installed',
      installedAbove: true,
    });

    try {
      expect(
        existsSync(join(dirname(repo.repoRoot), 'node_modules', 'fake-lib', 'index.d.ts')),
      ).toBe(true);
      expect(existsSync(join(repo.repoRoot, 'node_modules'))).toBe(false);
    } finally {
      await repo.cleanup();
    }
  });
});
