import type { ResolvedRevisions } from './check-out-revisions.js';
import { GitError, GitErrorCode } from './errors.js';
import { findComparison } from './merged-base.js';
import { BRANCHES, findNamed, type RepoContext } from './named-commit.js';
import { runNetworkGit } from './network-git.js';
import { findRemoteOf, type AskedRemote } from './pull-request-remote.js';
import { readRemote } from './remote.js';
import { checkRefSyntax, resolveCommit, type RefPair } from './resolve-refs.js';
import { environmentToAsk, readSignInSettings, type SignInSettings } from './sign-in-settings.js';
import { sweepStaleFolders } from './stale-sweep.js';
import { checkOutDownloaded, objectsToBorrow, type Download } from './temporary-repo.js';
import type { PullRequest } from './what-to-open.js';

export interface FoundPullRequest {
  refs: RefPair;
  download: Download;
  base: string;
}

interface Base {
  shown: string;
  refspecs: readonly string[];
  revision: string;
}

interface Answer {
  refs: ReadonlySet<string>;
  mainBranch: string | undefined;
}

const FETCHED_HEAD = 'refs/diffthread/head';
const FETCHED_BASE = 'refs/diffthread/base';

function readAnswer(listing: string): Answer {
  const lines = listing.split('\n').map((line) => line.split('\t'));
  const [mainBranch] = lines
    .filter(([value, name]) => name === 'HEAD' && value?.startsWith(`ref: ${BRANCHES}`) === true)
    .map(([value = '']) => value.slice(`ref: ${BRANCHES}`.length));

  return { refs: new Set(lines.map(([, name = '']) => name)), mainBranch };
}

function branchesCalled(baseRef: string | undefined, remote: string): string[] {
  if (baseRef === undefined) {
    return [];
  }

  const withoutRemote = [remote, 'origin']
    .filter((name) => baseRef.startsWith(`${name}/`))
    .map((name) => baseRef.slice(name.length + 1));

  return [...new Set([baseRef, ...withoutRemote])].filter((name) => name !== '');
}

function missing(number: string, repo: string): GitError {
  return new GitError(
    GitErrorCode.noPullRequest,
    `${repo} has no pull request #${number}. The number may be an issue's. ` +
      'For a pull request of another remote, give its address. ' +
      `To open a branch with that name, use --head ${number}.`,
  );
}

function branchThere(branch: string | undefined, { name, repo }: AskedRemote): Base {
  if (branch === undefined) {
    throw new GitError(
      GitErrorCode.noMainBranch,
      `${repo} doesn't say what its main branch is. Say what to compare with: --base <ref>.`,
    );
  }

  return {
    shown: `${name}/${branch}`,
    refspecs: [`+${BRANCHES}${branch}:${FETCHED_BASE}`],
    revision: FETCHED_BASE,
  };
}

async function baseHere(
  context: RepoContext,
  baseRef: string,
  { repo, canBorrow }: { repo: string; canBorrow: boolean },
): Promise<Base> {
  if (!canBorrow) {
    throw new GitError(
      GitErrorCode.unknownRef,
      `'${baseRef}' is not a branch of ${repo}. This clone is shallow or partial, ` +
        'so for a pull request --base has to be a branch there.',
    );
  }

  const { name, commit } = await findNamed(context, baseRef);

  return { shown: name, refspecs: [], revision: commit };
}

interface Asked {
  remote: AskedRemote;
  signIn: SignInSettings;
  answer: Answer;
}

async function ask(
  { repoRoot, signal }: RepoContext,
  remote: AskedRemote,
  wanted: readonly string[],
): Promise<Asked> {
  const { name, repo } = remote;
  const signIn = await readSignInSettings(repoRoot, name, signal);
  const listing = await runNetworkGit(['ls-remote', '--symref', '--', name, 'HEAD', ...wanted], {
    cwd: repoRoot,
    repo,
    signal,
    env: environmentToAsk(signIn),
  });

  return { remote, signIn, answer: readAnswer(listing) };
}

export async function findPullRequest(
  context: RepoContext,
  opened: PullRequest,
  baseRef: string | undefined,
): Promise<FoundPullRequest> {
  if (baseRef !== undefined) {
    checkRefSyntax(baseRef);
  }

  const number = String(opened.number);
  const pullRequest = `refs/pull/${number}/head`;
  const remote = await findRemoteOf(context, opened);
  const branches = branchesCalled(baseRef, remote.name);
  const wanted = [pullRequest, ...branches.map((branch) => `${BRANCHES}${branch}`)];
  const { answer, signIn } = await ask(context, remote, wanted);

  if (!answer.refs.has(pullRequest)) {
    throw missing(number, remote.repo);
  }

  const borrowed = await objectsToBorrow(context);
  const there = branches.find((branch) => answer.refs.has(`${BRANCHES}${branch}`));
  const base =
    baseRef === undefined || there !== undefined
      ? branchThere(there ?? answer.mainBranch, remote)
      : await baseHere(context, baseRef, { repo: remote.repo, canBorrow: borrowed !== undefined });

  return {
    refs: { baseRef: base.shown, headRef: `pull request #${number}` },
    download: {
      repo: remote.repo,
      signIn,
      borrowed,
      refspecs: [`+${pullRequest}:${FETCHED_HEAD}`, ...base.refspecs],
    },
    base: base.revision,
  };
}

export async function checkOutPullRequest(
  repoRoot: string,
  { refs, download, base }: FoundPullRequest,
  signal?: AbortSignal,
): Promise<ResolvedRevisions> {
  const remote = await readRemote(repoRoot, signal);

  await sweepStaleFolders(signal);

  const checkouts = await checkOutDownloaded(
    download,
    async (context) => {
      const headCommit = await resolveCommit(context, FETCHED_HEAD);
      const baseCommit = await resolveCommit(context, base);

      return findComparison(context, { baseCommit, headCommit }, refs);
    },
    signal,
  );

  return {
    repoRoot,
    headRef: refs.headRef,
    ...checkouts,
    ...(remote === undefined ? {} : { remote }),
    hasUncommittedChanges: false,
  };
}
