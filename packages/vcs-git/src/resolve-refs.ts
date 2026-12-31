import { compareCodePoints } from './compare-code-points.js';
import { GitError, GitErrorCode } from './errors.js';
import { runGitRaw, type GitResult } from './run-git.js';

export interface RefPair {
  baseRef: string;
  headRef: string;
}

export interface CommitPair {
  baseCommit: string;
  headCommit: string;
}

export interface RefContext {
  repoRoot: string;
  signal: AbortSignal | undefined;
}

async function shallowHint(context: RefContext): Promise<string> {
  const shallow = await runGitRaw(['rev-parse', '--is-shallow-repository'], {
    cwd: context.repoRoot,
    signal: context.signal,
  });

  return shallow.stdout.trim() === 'true'
    ? ' This is a shallow clone: fetch more history (e.g. `git fetch --unshallow`) and retry.'
    : '';
}

const REFLOG_OR_DATE = /@\{(?!(?:u|upstream|push)\})/i;

export function checkRefSyntax(ref: string): void {
  if (ref === '' || ref.startsWith('-')) {
    throw new GitError(
      GitErrorCode.unknownRef,
      `'${ref}' is not a valid ref: refs cannot be empty or start with '-'.`,
    );
  }

  if (REFLOG_OR_DATE.test(ref)) {
    throw new GitError(
      GitErrorCode.unknownRef,
      `'${ref}' depends on the reflog or the clock, so it can name a different commit each run. Use a branch, tag or commit id.`,
    );
  }
}

function parseCommit(context: RefContext, ref: string): Promise<GitResult> {
  return runGitRaw(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], {
    cwd: context.repoRoot,
    signal: context.signal,
  });
}

export async function commitIfThere(context: RefContext, ref: string): Promise<string | undefined> {
  const result = await parseCommit(context, ref);

  return result.exitCode === 0 ? result.stdout.trim() : undefined;
}

export async function resolveCommit(context: RefContext, ref: string, hint = ''): Promise<string> {
  checkRefSyntax(ref);

  const result = await parseCommit(context, ref);

  if (result.exitCode === 1) {
    throw new GitError(
      GitErrorCode.unknownRef,
      `Unknown ref '${ref}': no commit by that name.${hint}${await shallowHint(context)}`,
    );
  }

  if (result.exitCode !== 0) {
    throw new GitError(GitErrorCode.gitFailed, `Could not resolve '${ref}'.`, result.stderr.trim());
  }

  return result.stdout.trim();
}

export async function mergeBase(
  context: RefContext,
  commits: CommitPair,
  refs: RefPair,
): Promise<string> {
  const result = await runGitRaw(['merge-base', '--all', commits.baseCommit, commits.headCommit], {
    cwd: context.repoRoot,
    signal: context.signal,
  });
  const [base = ''] = result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .sort(compareCodePoints);

  if (result.exitCode === 1 && base === '') {
    throw new GitError(
      GitErrorCode.noMergeBase,
      `'${refs.baseRef}' and '${refs.headRef}' have no common ancestor (unrelated histories).${await shallowHint(context)}`,
    );
  }

  if (result.exitCode !== 0) {
    throw new GitError(GitErrorCode.gitFailed, 'git merge-base failed.', result.stderr.trim());
  }

  return base;
}

export async function resolveCommits(
  repoRoot: string,
  refs: RefPair,
  signal?: AbortSignal,
): Promise<CommitPair> {
  const context = { repoRoot, signal };
  const headCommit = await resolveCommit(context, refs.headRef);
  const baseTip = await resolveCommit(context, refs.baseRef);
  const baseCommit = await mergeBase(context, { baseCommit: baseTip, headCommit }, refs);

  return { baseCommit, headCommit };
}
