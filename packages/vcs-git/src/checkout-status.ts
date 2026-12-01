import { FILTER_KEYS, listConfigSubsections } from './config-keys.js';
import { runGit } from './run-git.js';

export async function hasUncommittedChanges(
  repoRoot: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const filters = await listConfigSubsections(repoRoot, FILTER_KEYS, signal);
  const relaxed = filters.flatMap((name) => ['-c', `filter.${name}.required=false`]);
  const status = await runGit([...relaxed, 'status', '--porcelain', '--untracked-files=no'], {
    cwd: repoRoot,
    signal,
  });

  return status !== '';
}
