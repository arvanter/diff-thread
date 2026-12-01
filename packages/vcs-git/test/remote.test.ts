import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseRemoteUrl, readRemote } from '../src/remote.js';
import { makeRepo, useGitConfig } from './helpers/make-repo.js';

describe('parseRemoteUrl', () => {
  it.each([
    ['git@github.com:Owner/Repo.git', 'github.com:Owner/Repo.git', 'github.com/owner/repo'],
    [
      'https://github.com/Owner/Repo.git',
      'https://github.com/Owner/Repo.git',
      'github.com/owner/repo',
    ],
    ['https://GitHub.com/Owner/Repo', 'https://GitHub.com/Owner/Repo', 'github.com/owner/repo'],
    ['https://github.com/o/R.GIT', 'https://github.com/o/R.GIT', 'github.com/o/r'],
    [
      'https://x-access-token:ghp_SECRET@github.com/Owner/Repo.git',
      'https://github.com/Owner/Repo.git',
      'github.com/owner/repo',
    ],
    ['https://ghp_SECRET@github.com/o/r.git', 'https://github.com/o/r.git', 'github.com/o/r'],
    ['https://user:p@SECRET@github.com/o/r.git', 'https://github.com/o/r.git', 'github.com/o/r'],
    ['user:p@SECRET@github.com:o/r.git', 'github.com:o/r.git', 'github.com/o/r'],
    [
      'https://gitlab.com/o/r.git?private_token=SECRET#SECRET',
      'https://gitlab.com/o/r.git',
      'gitlab.com/o/r',
    ],
    [
      'https://Org@dev.azure.com/Org/Project/_git/Repo',
      'https://dev.azure.com/Org/Project/_git/Repo',
      'dev.azure.com/org/project/_git/repo',
    ],
    ['git@host.xz:repo@v2', 'host.xz:repo@v2', 'host.xz/repo@v2'],
    [
      'ssh://git@gitlab.example.com:2222/group/sub/repo.git',
      'ssh://gitlab.example.com:2222/group/sub/repo.git',
      'gitlab.example.com/group/sub/repo',
    ],
    ['git://host.xz/o/r.git/', 'git://host.xz/o/r.git/', 'host.xz/o/r'],
    ['ssh://[::1]:22/o/r.git', 'ssh://[::1]:22/o/r.git', '::1/o/r'],
  ])('%s', (configured, url, id) => {
    expect(parseRemoteUrl(configured)).toEqual({ url, id });
  });

  it('gives SSH and HTTPS clones of one repo the same id', () => {
    const ssh = parseRemoteUrl('git@github.com:o/r.git');
    const https = parseRemoteUrl('https://user:token@github.com/o/r.git');

    expect(ssh?.id).toBe(https?.id);
  });

  it.each([
    'https://a:SECRET@SECRET@h.io/o/r',
    'ssh://u:SECRET@SECRET@h.io:22/o/r',
    'a:SECRET@SECRET@h.io:o/r',
    'https://h.io/o/r?t=SECRET',
    'https://h.io/o/r#SECRET',
    'https://a:SECRET@h.io?t=SECRET',
  ])('leaks no secret from %s', (configured) => {
    expect(JSON.stringify(parseRemoteUrl(configured) ?? {})).not.toContain('SECRET');
  });

  it.each([
    '/srv/git/repo.git',
    '../sibling',
    './repo',
    'C:\\repos\\thing',
    'C:/repos/thing',
    'file:///srv/git/repo.git',
    'https://github.com',
    'not a url',
    '',
  ])('has no identity for %j', (configured) => {
    expect(parseRemoteUrl(configured)).toBeUndefined();
  });
});

describe('readRemote', { timeout: 60_000 }, () => {
  let restoreConfig: () => Promise<void>;

  beforeAll(async () => {
    restoreConfig = await useGitConfig();
  });

  afterAll(async () => {
    await restoreConfig();
  });

  it('prefers origin, else the first remote by code point, else none', async () => {
    const repo = await makeRepo();

    try {
      expect(await readRemote(repo.dir)).toBeUndefined();

      await repo.git('remote', 'add', 'zeta', 'https://example.com/z/zeta.git');
      await repo.git('remote', 'add', 'alpha', 'git@example.com:a/alpha.git');
      expect(await readRemote(repo.dir)).toEqual({
        url: 'example.com:a/alpha.git',
        id: 'example.com/a/alpha',
      });

      await repo.git('remote', 'add', 'origin', 'https://tok@example.com/o/origin.git');
      expect(await readRemote(repo.dir)).toEqual({
        url: 'https://example.com/o/origin.git',
        id: 'example.com/o/origin',
      });
    } finally {
      await repo.cleanup();
    }
  });

  it('applies insteadOf rewrites', async () => {
    const repo = await makeRepo();

    try {
      await repo.git('config', 'url.https://github.com/.insteadOf', 'gh:');
      await repo.git('remote', 'add', 'origin', 'gh:o/r.git');
      expect(await readRemote(repo.dir)).toEqual({
        url: 'https://github.com/o/r.git',
        id: 'github.com/o/r',
      });
    } finally {
      await repo.cleanup();
    }
  });
});
