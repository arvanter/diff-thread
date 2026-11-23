import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const exec = promisify(execFile);

export interface FixtureRepo {
  repoRoot: string;
  baseRef: string;
  headRef: string;
  cleanup: () => Promise<void>;
}

async function git(repoRoot: string, args: string[]): Promise<string> {
  const { stdout } = await exec('git', args, { cwd: repoRoot });

  return stdout.trim();
}

export async function buildFixtureRepo(fixtureDir: string): Promise<FixtureRepo> {
  const repoRoot = await mkdtemp(join(tmpdir(), 'diffthread-fixture-'));

  const cleanup = async (): Promise<void> => {
    await rm(repoRoot, { recursive: true, force: true });
  };

  try {
    await exec('git', ['init', '--initial-branch=main'], { cwd: repoRoot });
    await exec('git', ['config', 'user.email', 'fixtures@diffthread.dev'], { cwd: repoRoot });
    await exec('git', ['config', 'user.name', 'DiffThread Fixtures'], { cwd: repoRoot });

    await cp(join(fixtureDir, 'base'), repoRoot, { recursive: true });
    await git(repoRoot, ['add', '-A']);
    await git(repoRoot, ['commit', '-m', 'base', '--allow-empty']);
    const baseRef = await git(repoRoot, ['rev-parse', 'HEAD']);

    await cp(join(fixtureDir, 'head'), repoRoot, { recursive: true });
    await git(repoRoot, ['add', '-A']);
    await git(repoRoot, ['commit', '-m', 'head', '--allow-empty']);
    const headRef = await git(repoRoot, ['rev-parse', 'HEAD']);

    return { repoRoot, baseRef, headRef, cleanup };
  } catch (error) {
    await cleanup();

    throw error;
  }
}
