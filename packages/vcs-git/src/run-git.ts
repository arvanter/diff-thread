import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { endProcessTree } from './end-process-tree.js';
import { GitError, GitErrorCode } from './errors.js';

export interface GitRunOptions {
  cwd?: string | undefined;
  signal?: AbortSignal | undefined;
  env?: Record<string, string>;
  endsWholeTree?: boolean;
}

export interface GitResult {
  exitCode: number;
  stdout: string;
  stdoutBytes: Buffer;
  stderr: string;
}

const STRIPPED_VARIABLES = new Set([
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_COMMON_DIR',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_NAMESPACE',
  'GIT_PREFIX',
  'GIT_EXTERNAL_DIFF',
  'GIT_DIFF_OPTS',
  'GIT_CONFIG_PARAMETERS',
  'GIT_CONFIG_COUNT',
  'GIT_SHALLOW_FILE',
  'GIT_GRAFT_FILE',
]);

const STRIPPED_PREFIXES = ['GIT_CONFIG_KEY_', 'GIT_CONFIG_VALUE_'];

function isStripped(name: string): boolean {
  const upper = name.toUpperCase();

  return STRIPPED_VARIABLES.has(upper) || STRIPPED_PREFIXES.some((p) => upper.startsWith(p));
}

export function gitEnvironment(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};

  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined && !isStripped(name)) {
      env[name] = value;
    }
  }

  return {
    ...env,
    LC_ALL: 'C',
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: 'never',
    GIT_ASKPASS: '',
    SSH_ASKPASS: '',
    GIT_OPTIONAL_LOCKS: '0',
    GIT_ATTR_NOSYSTEM: '1',
    GIT_NO_REPLACE_OBJECTS: '1',
    ...extra,
  };
}

function toSpawnError(error: Error, cwd: string | undefined): Error {
  if (error.name === 'AbortError') {
    return error;
  }

  if (cwd !== undefined && !existsSync(cwd)) {
    return new GitError(
      GitErrorCode.gitFailed,
      `Cannot run git in ${cwd}: the folder does not exist.`,
    );
  }

  if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
    return new GitError(
      GitErrorCode.gitNotFound,
      'git was not found on PATH. DiffThread needs git 2.33 or later.',
    );
  }

  return new GitError(GitErrorCode.gitFailed, 'git could not be started.', error.message);
}

function collect(stdout: Buffer[], stderr: Buffer[], code: number | null): GitResult | GitError {
  try {
    const stdoutBytes = Buffer.concat(stdout);

    return {
      exitCode: code ?? -1,
      stdout: stdoutBytes.toString('utf8'),
      stdoutBytes,
      stderr: Buffer.concat(stderr).toString('utf8'),
    };
  } catch (error) {
    return new GitError(
      GitErrorCode.gitFailed,
      'git produced more output than DiffThread can hold.',
      error instanceof Error ? error.message : undefined,
    );
  }
}

function subcommand(args: readonly string[]): string {
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? '';

    if (arg === '-c') {
      i += 1;
    } else if (!arg.startsWith('-')) {
      return arg;
    }
  }

  return 'command';
}

function abortError(signal: AbortSignal): Error {
  const error = new Error('The operation was aborted.', { cause: signal.reason });

  error.name = 'AbortError';

  return error;
}

const STUCK_AFTER_MS = 3000;

function start(args: readonly string[], options: GitRunOptions): ChildProcess {
  const { cwd, signal, env, endsWholeTree = false } = options;

  return spawn('git', args, {
    env: gitEnvironment(env),
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    detached: endsWholeTree && process.platform !== 'win32',
    ...(cwd === undefined ? {} : { cwd }),
    ...(signal === undefined || endsWholeTree ? {} : { signal }),
  });
}

function onStop(signal: AbortSignal | undefined, stop: (error: Error) => void): () => void {
  if (signal === undefined) {
    return () => undefined;
  }

  const listener = (): void => stop(abortError(signal));

  signal.addEventListener('abort', listener, { once: true });

  return () => signal.removeEventListener('abort', listener);
}

export function runGitRaw(
  args: readonly string[],
  options: GitRunOptions = {},
): Promise<GitResult> {
  if (options.signal?.aborted === true) {
    return Promise.reject(abortError(options.signal));
  }

  return new Promise((resolve, reject) => {
    const child = start(args, options);
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let failure: Error | undefined;

    const stopListening = onStop(
      options.endsWholeTree === true ? options.signal : undefined,
      (error) => {
        failure = error;
        endProcessTree(child);
        setTimeout(() => reject(error), STUCK_AFTER_MS).unref();
      },
    );

    child.stdout?.on('data', (chunk: Buffer) => stdout.push(chunk));
    child.stderr?.on('data', (chunk: Buffer) => stderr.push(chunk));
    child.once('error', (error) => {
      failure = toSpawnError(error, options.cwd);

      if (child.pid === undefined) {
        stopListening();
        reject(failure);
      }
    });
    child.once('close', (code) => {
      stopListening();

      if (failure !== undefined) {
        reject(failure);

        return;
      }

      const result = collect(stdout, stderr, code);

      if (result instanceof GitError) {
        reject(result);
      } else {
        resolve(result);
      }
    });
  });
}

export async function runGitChecked(
  args: readonly string[],
  options: GitRunOptions = {},
): Promise<GitResult> {
  const result = await runGitRaw(args, options);

  if (result.exitCode !== 0) {
    throw new GitError(
      GitErrorCode.gitFailed,
      `git ${subcommand(args)} failed with exit code ${String(result.exitCode)}.`,
      result.stderr.trim(),
    );
  }

  return result;
}

export async function runGit(
  args: readonly string[],
  options: GitRunOptions = {},
): Promise<string> {
  return (await runGitChecked(args, options)).stdout;
}
