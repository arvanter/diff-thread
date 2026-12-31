import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { analyze } from '@diffthread/core';
import * as git from '@diffthread/vcs-git';
import { run } from '../src/program.js';
import { makeRepo, useGitConfig, type TestRepo } from '../../vcs-git/test/helpers/make-repo.js';
import { harness } from './helpers/cli-harness.js';

const CONFIG = JSON.stringify({ compilerOptions: { strict: true, types: [] }, include: ['src'] });

let repo: TestRepo;
let restoreConfig: () => Promise<void>;

beforeAll(async () => {
  restoreConfig = await useGitConfig();
  repo = await makeRepo();
  await repo.write('shop/tsconfig.app.json', CONFIG);
  await repo.write('shop/src/total.ts', 'export const total = (): number => 1;\n');
  await repo.write('admin/tsconfig.json', CONFIG);
  await repo.write('admin/src/users.ts', 'export const users = (): number => 1;\n');
  await repo.commit('start');
  await repo.git('checkout', '--quiet', '-b', 'feat/x');
  await repo.write('shop/src/total.ts', 'export const total = (): number => 2;\n');
  await repo.commit('change the total');
  await repo.git('checkout', '--quiet', '-b', 'feat/both');
  await repo.write('admin/src/users.ts', 'export const users = (): number => 2;\n');
  await repo.commit('change the users');
  await repo.git('checkout', '--quiet', 'main');
}, 60_000);

afterAll(async () => {
  await repo.cleanup();
  await restoreConfig();
});

async function analyzeWith(...flags: string[]) {
  const { out, deps } = harness(analyze, [], {
    vcs: git,
    findRevisions: git.findRevisions,
    cwd: () => repo.dir,
  });

  await run(['node', 'diffthread', 'analyze', '--json', ...flags], deps);

  return out;
}

describe('one word on a real repository', { timeout: 60_000 }, () => {
  it('gives, byte for byte, what the refs and the project written out give', async () => {
    const short = await analyzeWith('feat/x');
    const long = await analyzeWith(
      ...['--base', 'main', '--head', 'feat/x', '--project', 'shop/tsconfig.app.json'],
    );

    expect(short.stderr).toBe(
      [
        'diffthread: opening feat/x, compared with main',
        'diffthread: using the project shop/tsconfig.app.json',
        '',
      ].join('\n'),
    );
    expect(short.stdout).toContain('shop/src/total.ts');
    expect(short.stdout).toBe(long.stdout);
  });

  it('lists both projects of a change in two of them, where nobody can pick', async () => {
    const { exitCode, stdout, stderr } = await analyzeWith('feat/both');

    expect(exitCode).toBe(1);
    expect(stdout).toBe('');
    expect(stderr).toContain(
      'npx diffthread analyze feat/both --json --project admin/tsconfig.json\n',
    );
    expect(stderr).toContain(
      'npx diffthread analyze feat/both --json --project shop/tsconfig.app.json\n',
    );
    expect(await repo.git('worktree', 'list')).not.toContain('diffthread-');
  });
});
