import { runGitRaw } from './run-git.js';
import { checkRefSyntax, commitIfThere, resolveCommit, type RefContext } from './resolve-refs.js';

export interface NamedCommit {
  name: string;
  commit: string;
}

export interface RepoContext extends RefContext {
  remote: string | undefined;
}

const CHECKED_OUT = 'HEAD';

export const BRANCHES = 'refs/heads/';
const STARTS_AT_HEAD = /^HEAD(?:$|[~^@:])/;
const FETCH_HINT = ' A branch that is new on the remote needs a `git fetch` first.';

export async function pointsTo(context: RefContext, ref: string): Promise<string | undefined> {
  const result = await runGitRaw(['symbolic-ref', '--quiet', ref], {
    cwd: context.repoRoot,
    signal: context.signal,
  });

  return result.exitCode === 0 ? result.stdout.trim() : undefined;
}

export async function branchIfThere(
  context: RepoContext,
  name: string,
): Promise<NamedCommit | undefined> {
  const commit = await commitIfThere(context, `${BRANCHES}${name}`);

  return commit === undefined ? undefined : { name, commit };
}

export async function remoteBranchIfThere(
  context: RepoContext,
  name: string,
): Promise<NamedCommit | undefined> {
  if (context.remote === undefined) {
    return undefined;
  }

  const shown = `${context.remote}/${name}`;
  const commit = await commitIfThere(context, `refs/remotes/${shown}`);

  return commit === undefined ? undefined : { name: shown, commit };
}

export async function findNamed(context: RepoContext, name: string): Promise<NamedCommit> {
  checkRefSyntax(name);

  const branch = STARTS_AT_HEAD.test(name)
    ? undefined
    : ((await branchIfThere(context, name)) ?? (await remoteBranchIfThere(context, name)));

  return branch ?? { name, commit: await resolveCommit(context, name, FETCH_HINT) };
}

export async function findCheckedOut(context: RepoContext): Promise<NamedCommit> {
  const ref = await pointsTo(context, CHECKED_OUT);
  const name = ref?.startsWith(BRANCHES) === true ? ref.slice(BRANCHES.length) : CHECKED_OUT;

  return { name, commit: await resolveCommit(context, CHECKED_OUT) };
}
