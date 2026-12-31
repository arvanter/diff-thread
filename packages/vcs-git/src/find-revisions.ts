import {
  checkOutRevisions,
  getUnifiedDiff,
  type FoundCommits,
  type ResolvedRevisions,
} from './check-out-revisions.js';
import { ensureGitVersion } from './git-version.js';
import { findMainBranch } from './main-branch.js';
import { findComparison } from './merged-base.js';
import { findCheckedOut, findNamed, type NamedCommit, type RepoContext } from './named-commit.js';
import { checkOutPullRequest, findPullRequest } from './pull-request.js';
import { firstRemote } from './remote.js';
import { findRepoRoot } from './repo-root.js';
import { whatToOpen, WhatToOpenKind, type PullRequest } from './what-to-open.js';

export interface FindRevisionsOptions {
  /** Any directory inside the repository. */
  repoRoot: string;
  /** A branch or other ref, or a pull request: its number, `#` with its number, or its address. */
  what?: string;
  /** Defaults to the main branch. */
  baseRef?: string;
  /** Read as a ref only, never as a pull request. Not together with `what`. */
  headRef?: string;
  signal?: AbortSignal;
}

export interface RevisionsAdapter {
  /** Checks out the commits that were found, whatever refs it is given. */
  resolveRevisions: (options: { signal?: AbortSignal }) => Promise<ResolvedRevisions>;
  getUnifiedDiff: typeof getUnifiedDiff;
}

export interface FoundRevisions {
  /** Absolute path to the repository's top level. */
  repoRoot: string;
  /** The names to show for what is compared. */
  baseRef: string;
  headRef: string;
  adapter: RevisionsAdapter;
}

function checkOutAdapter(found: FoundCommits): RevisionsAdapter {
  return {
    resolveRevisions: ({ signal }) => checkOutRevisions(found, signal),
    getUnifiedDiff,
  };
}

async function compareNamed(
  context: RepoContext,
  head: NamedCommit,
  baseRef: string | undefined,
): Promise<FoundRevisions> {
  const { repoRoot } = context;
  const base =
    baseRef === undefined ? await findMainBranch(context) : await findNamed(context, baseRef);
  const refs = { baseRef: base.name, headRef: head.name };
  const commits = await findComparison(
    context,
    { baseCommit: base.commit, headCommit: head.commit },
    refs,
  );

  return {
    repoRoot,
    ...refs,
    adapter: checkOutAdapter({ repoRoot, headRef: head.name, ...commits }),
  };
}

async function comparePullRequest(
  context: RepoContext,
  opened: PullRequest,
  baseRef: string | undefined,
): Promise<FoundRevisions> {
  const { repoRoot } = context;
  const found = await findPullRequest(context, opened, baseRef);

  return {
    repoRoot,
    ...found.refs,
    adapter: {
      resolveRevisions: ({ signal }) => checkOutPullRequest(repoRoot, found, signal),
      getUnifiedDiff,
    },
  };
}

/** Works out what to compare. Requires git 2.33 or later. Failures reject with a `GitError`. */
export async function findRevisions(options: FindRevisionsOptions): Promise<FoundRevisions> {
  const { signal, baseRef } = options;
  const opened = options.what === undefined ? undefined : whatToOpen(options.what);

  await ensureGitVersion(signal);

  const repoRoot = await findRepoRoot(options.repoRoot, signal);
  const context = { repoRoot, signal, remote: await firstRemote(repoRoot, signal) };

  if (opened?.kind === WhatToOpenKind.pullRequest) {
    return comparePullRequest(context, opened, baseRef);
  }

  const name = opened?.name ?? options.headRef;
  const head = name === undefined ? await findCheckedOut(context) : await findNamed(context, name);

  return compareNamed(context, head, baseRef);
}
