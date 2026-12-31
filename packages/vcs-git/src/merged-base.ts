import { GitError, GitErrorCode } from './errors.js';
import { mergeBase, type CommitPair, type RefContext, type RefPair } from './resolve-refs.js';
import { runGit } from './run-git.js';

async function commitsBetween(
  context: RefContext,
  range: string,
  selection: string,
): Promise<string[]> {
  const listing = await runGit(['rev-list', selection, range], {
    cwd: context.repoRoot,
    signal: context.signal,
  });

  return listing.split('\n').filter((line) => line !== '');
}

async function mergeOf(
  context: RefContext,
  { baseCommit, headCommit }: CommitPair,
): Promise<string | undefined> {
  const range = `${headCommit}..${baseCommit}`;
  const descendants = new Set(await commitsBetween(context, range, '--ancestry-path'));
  const line = await commitsBetween(context, range, '--first-parent');

  return line.filter((commit) => descendants.has(commit)).at(-1);
}

export async function findComparison(
  context: RefContext,
  tips: CommitPair,
  refs: RefPair,
): Promise<CommitPair> {
  const { headCommit } = tips;
  let baseCommit = await mergeBase(context, tips, refs);

  if (baseCommit === headCommit) {
    const merge = await mergeOf(context, tips);

    if (merge !== undefined) {
      baseCommit = await mergeBase(context, { baseCommit: `${merge}^1`, headCommit }, refs);
    }
  }

  if (baseCommit === headCommit) {
    throw new GitError(
      GitErrorCode.nothingToCompare,
      `Nothing to compare: '${refs.headRef}' has no commits of its own next to '${refs.baseRef}'. ` +
        'Name another branch or a pull request, or say what to compare with: --base <ref>.',
    );
  }

  return { baseCommit, headCommit };
}
