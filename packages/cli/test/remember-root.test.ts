import type { ResolvedRevisions, VcsAdapter } from '@diffthread/core';
import { expect, it } from 'vitest';
import { rememberRoot } from '../src/remember-root.js';

it('knows the top folder of the repository once the adapter found it, and guesses none before', async () => {
  const revisions = { repoRoot: '/work/shop' } as Partial<ResolvedRevisions> as ResolvedRevisions;
  const { vcs, repoRoot } = rememberRoot({
    resolveRevisions: async () => Promise.resolve(revisions),
  } as Partial<VcsAdapter> as VcsAdapter);

  expect(repoRoot).toThrow('before the analysis found it');
  expect(await vcs.resolveRevisions({ repoRoot: '/work/shop/src', baseRef: 'a' })).toBe(revisions);
  expect(repoRoot()).toBe('/work/shop');
});
