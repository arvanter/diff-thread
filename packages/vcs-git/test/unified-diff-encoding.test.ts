import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GitError } from '../src/errors.js';
import { unifiedDiff } from '../src/unified-diff.js';
import { makeRepo, useGitConfig, type TestRepo } from './helpers/make-repo.js';

function gitWithInput(dir: string, args: string[], input: Buffer): string {
  const result = spawnSync('git', args, { cwd: dir, input });

  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr.toString()}`);
  }

  return result.stdout.toString().trim();
}

async function addRawPath(repo: TestRepo, pathBytes: Buffer): Promise<void> {
  const blob = gitWithInput(repo.dir, ['hash-object', '-w', '--stdin'], Buffer.from('x\n'));
  const entry = Buffer.concat([Buffer.from(`100644 ${blob}\t`), pathBytes, Buffer.from('\n')]);

  gitWithInput(repo.dir, ['update-index', '--add', '--index-info'], entry);
  await repo.git('commit', '-m', 'head');
}

describe('getUnifiedDiff with a non-UTF-8 path', { timeout: 120_000 }, () => {
  let repo: TestRepo;
  let restoreConfig: () => Promise<void>;

  beforeAll(async () => {
    restoreConfig = await useGitConfig();
    repo = await makeRepo();
    await repo.write('ok.ts', 'export const ok = 1;\n');
    await repo.git('add', '-A');
    await repo.git('commit', '-m', 'base');
    await repo.git('branch', 'pr-base');
    await addRawPath(repo, Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x2e, 0x74, 0x73]));
  }, 120_000);

  afterAll(async () => {
    await repo.cleanup();
    await restoreConfig();
  });

  it('rejects the diff instead of replacing the invalid bytes', async () => {
    const commits = {
      baseCommit: await repo.git('rev-parse', 'pr-base'),
      headCommit: await repo.git('rev-parse', 'HEAD'),
    };

    const error: unknown = await unifiedDiff(repo.dir, commits).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(GitError);
    expect(String(error)).toMatch(/UTF-8/);
  });
});
