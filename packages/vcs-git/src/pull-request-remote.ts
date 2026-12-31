import { GitError, GitErrorCode } from './errors.js';
import type { RepoContext } from './named-commit.js';
import { parseRemoteUrl, readAddresses, readRemotes, type Remote } from './remote.js';
import type { PullRequest, PullRequestAddress } from './what-to-open.js';

export interface AskedRemote {
  name: string;
  repo: string;
}

const OVER_HTTP = /^https?:/i;

function isSameHost(host: string, wanted: string, isSsh: boolean): boolean {
  const isAlias =
    host === `ssh.${wanted}` ||
    !host.includes('.') ||
    (host.startsWith(wanted) && /^[-_.]/.test(host.slice(wanted.length)));

  return host === wanted || (isSsh && isAlias);
}

function fits({ addresses }: Remote, wanted: string): boolean {
  const end = wanted.indexOf('/');

  return addresses.some(({ id, url }) => {
    const pathStart = id.indexOf('/');

    return (
      id.slice(pathStart) === wanted.slice(end) &&
      isSameHost(id.slice(0, pathStart), wanted.slice(0, end), !OVER_HTTP.test(url))
    );
  });
}

function repoOf({ name, addresses }: Remote): string {
  return addresses[0]?.id ?? `the remote '${name}'`;
}

function described(remote: Remote): string {
  const [address] = remote.addresses;

  return address === undefined ? remote.name : `${remote.name} (${address.id})`;
}

async function remoteAt(context: RepoContext, { host, repo }: PullRequestAddress): Promise<Remote> {
  const remotes = await readRemotes(context.repoRoot, context.signal);
  const wanted = parseRemoteUrl(`https://${host}/${repo}`)?.id ?? '';
  const fitting = remotes.filter((remote) => fits(remote, wanted));
  const chosen = fitting.find(({ name }) => name === context.remote) ?? fitting[0];

  if (chosen === undefined) {
    throw new GitError(
      GitErrorCode.noPullRequest,
      `That pull request is of ${wanted}, which is not a remote of this repository. ` +
        `Its remotes: ${remotes.map(described).join(', ')}.`,
    );
  }

  return chosen;
}

export async function findRemoteOf(
  context: RepoContext,
  { number, address }: PullRequest,
): Promise<AskedRemote> {
  if (context.remote === undefined) {
    throw new GitError(
      GitErrorCode.noPullRequest,
      `Can't open pull request #${String(number)}: this repository has no remote to ask for it. ` +
        `To open a branch with that name, use --head ${String(number)}.`,
    );
  }

  const remote =
    address === undefined
      ? await readAddresses(context.repoRoot, context.remote, context.signal)
      : await remoteAt(context, address);

  return { name: remote.name, repo: repoOf(remote) };
}
