import { GitError, GitErrorCode } from './errors.js';
import {
  branchIfThere,
  pointsTo,
  remoteBranchIfThere,
  type NamedCommit,
  type RepoContext,
} from './named-commit.js';

const USUAL_NAMES = ['main', 'master'] as const;

type Look = (context: RepoContext, name: string) => Promise<NamedCommit | undefined>;

async function remoteHead(context: RepoContext): Promise<NamedCommit | undefined> {
  const branches = `refs/remotes/${context.remote ?? ''}/`;
  const target =
    context.remote === undefined ? undefined : await pointsTo(context, `${branches}HEAD`);

  return target?.startsWith(branches) === true
    ? remoteBranchIfThere(context, target.slice(branches.length))
    : undefined;
}

async function withUsualName(context: RepoContext, look: Look): Promise<NamedCommit[]> {
  const found: NamedCommit[] = [];

  for (const name of USUAL_NAMES) {
    const branch = await look(context, name);

    if (branch !== undefined) {
      found.push(branch);
    }
  }

  return found;
}

function notFound(found: readonly NamedCommit[], remote: string | undefined): GitError {
  const reason =
    found.length === 0
      ? 'there is no branch called main or master'
      : `there are both ${found.map(({ name }) => `'${name}'`).join(' and ')}`;
  const askRemote =
    remote === undefined
      ? ''
      : ` To let git ask the remote for it, run \`git remote set-head ${remote} --auto\`.`;

  return new GitError(
    GitErrorCode.noMainBranch,
    `Could not work out the main branch: ${reason}. Say what to compare with: --base <ref>.${askRemote}`,
  );
}

export async function findMainBranch(context: RepoContext): Promise<NamedCommit> {
  const pointedTo = await remoteHead(context);

  if (pointedTo !== undefined) {
    return pointedTo;
  }

  const onRemote = await withUsualName(context, remoteBranchIfThere);
  const found = onRemote.length > 0 ? onRemote : await withUsualName(context, branchIfThere);
  const [only] = found;

  if (only === undefined || found.length > 1) {
    throw notFound(found, context.remote);
  }

  return only;
}
