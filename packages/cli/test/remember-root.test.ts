import type { ResolvedRevisions, VcsAdapter } from '@diffthread/core';
import type { FoundRevisions } from '@diffthread/vcs-git';
import { expect, it } from 'vitest';
import { rememberRoot } from '../src/remember-root.js';

const unused = async (): Promise<never> => Promise.reject(new Error('unused'));

it('knows the top folder of the repository once the adapter found it, and guesses none before', async () => {
  const revisions = { repoRoot: '/work/shop' } as Partial<ResolvedRevisions> as ResolvedRevisions;
  const { vcs, repoRoot } = rememberRoot(
    {
      resolveRevisions: async () => Promise.resolve(revisions),
    } as Partial<VcsAdapter> as VcsAdapter,
    unused,
  );

  expect(repoRoot).toThrow('before the analysis found it');
  expect(await vcs.resolveRevisions({ repoRoot: '/work/shop/src', baseRef: 'a' })).toBe(revisions);
  expect(repoRoot()).toBe('/work/shop');
});

it('knows it as well once what to compare was found', async () => {
  const found = { repoRoot: '/work/shop' } as Partial<FoundRevisions> as FoundRevisions;
  const { findRevisions, repoRoot } = rememberRoot(
    { resolveRevisions: unused, getUnifiedDiff: unused },
    async () => Promise.resolve(found),
  );

  expect(repoRoot).toThrow('before the analysis found it');
  expect(await findRevisions({ repoRoot: '/work/shop/src', what: '7' })).toBe(found);
  expect(repoRoot()).toBe('/work/shop');
});
