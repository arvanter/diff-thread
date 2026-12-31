import { GitError, GitErrorCode } from './errors.js';
import { runGitRaw } from './run-git.js';

export interface NetworkCall {
  cwd: string;
  repo: string;
  env: Record<string, string>;
  signal?: AbortSignal | undefined;
}

interface Trouble {
  code: GitErrorCode;
  signs: RegExp;
  says: (repo: string) => string;
}

const TROUBLES: readonly Trouble[] = [
  {
    code: GitErrorCode.remoteUnreachable,
    signs:
      /could not resolve|failed to connect|couldn't connect|could not connect|unable to connect|connection (?:timed out|refused|reset)|operation timed out|network is unreachable|no route to host/i,
    says: (repo) => `Can't reach ${repo}: there is no network, or the server doesn't answer.`,
  },
  {
    code: GitErrorCode.noAccess,
    signs:
      /could not read (?:username|password)|authentication failed|permission denied|access denied|returned error: 40[134]|not found|not appear to be a git repository|host key verification failed/i,
    says: (repo) =>
      `No access to ${repo}, or there is no such repository. DiffThread uses the sign-in git has, and never asks for a password.`,
  },
];

const PASSWORD_IN_ADDRESS = /(:\/\/)[^/\s]*@/g;
const SIGNATURE_OF_GIT = /^(?:fatal|error): /;

function shown(line: string): string {
  return (
    line
      .replace(PASSWORD_IN_ADDRESS, '$1')
      // eslint-disable-next-line no-control-regex -- matching control characters is the point: a server can send them to the terminal
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, '?')
  );
}

function networkError(stderr: string, repo: string): GitError {
  const lines = stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');

  for (const { code, signs, says } of TROUBLES) {
    const line = lines.filter((text) => signs.test(text)).at(-1);

    if (line !== undefined) {
      return new GitError(code, `${says(repo)} git says: ${shown(line)}`);
    }
  }

  const last = lines.filter((line) => SIGNATURE_OF_GIT.test(line)).at(-1) ?? lines.at(-1);

  return new GitError(
    GitErrorCode.gitFailed,
    `Could not read ${repo}. git says: ${shown(last ?? 'nothing')}`,
  );
}

export async function runNetworkGit(args: readonly string[], call: NetworkCall): Promise<string> {
  const { cwd, repo, env, signal } = call;
  const result = await runGitRaw(args, { cwd, env, signal, endsWholeTree: true });

  if (result.exitCode !== 0) {
    throw networkError(result.stderr, repo);
  }

  return result.stdout;
}
