import { checkOutRevisions, type ResolvedRevisions } from './check-out-revisions.js';
import { ensureGitVersion } from './git-version.js';
import { findRepoRoot } from './repo-root.js';
import { resolveCommits } from './resolve-refs.js';

export { getUnifiedDiff, type ResolvedRevisions } from './check-out-revisions.js';
export { GitError, GitErrorCode } from './errors.js';
export {
  findRevisions,
  type FindRevisionsOptions,
  type FoundRevisions,
  type RevisionsAdapter,
} from './find-revisions.js';

export interface ResolveRevisionsOptions {
  repoRoot: string;
  baseRef: string;
  /** Defaults to `HEAD`. */
  headRef?: string;
  signal?: AbortSignal;
}

/** Requires git 2.33 or later. Failures reject with a `GitError`. */
export async function resolveRevisions(
  options: ResolveRevisionsOptions,
): Promise<ResolvedRevisions> {
  const { signal } = options;
  const headRef = options.headRef ?? 'HEAD';

  await ensureGitVersion(signal);

  const repoRoot = await findRepoRoot(options.repoRoot, signal);
  const commits = await resolveCommits(repoRoot, { baseRef: options.baseRef, headRef }, signal);

  return checkOutRevisions({ repoRoot, headRef, ...commits }, signal);
}
