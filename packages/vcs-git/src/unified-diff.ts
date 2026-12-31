import { listConfigKeys } from './config-keys.js';
import type { CommitPair } from './resolve-refs.js';
import { GitError, GitErrorCode } from './errors.js';
import { runGitChecked } from './run-git.js';

const PINNED_CONFIG = [
  'core.quotePath=false',
  'core.attributesFile=/dev/null',
  'core.bigFileThreshold=512m',
  'diff.renames=true',
  'diff.renameLimit=100000',
  'diff.suppressBlankEmpty=false',
];

const PINNED_FLAGS = [
  '--no-color',
  '--no-ext-diff',
  '--no-textconv',
  '--src-prefix=a/',
  '--dst-prefix=b/',
  '--no-relative',
  '--diff-algorithm=histogram',
  '--indent-heuristic',
  '--unified=3',
  '--inter-hunk-context=0',
  '--find-renames=50%',
  '--full-index',
  '--ignore-submodules=none',
  '--submodule=short',
  '-O/dev/null',
];

const COMMIT_ID = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;

async function driverBinaryOverrides(cwd: string, signal?: AbortSignal): Promise<string[]> {
  const keys = await listConfigKeys(cwd, String.raw`^diff\..+\.binary$`, signal);

  return keys.map((key) => `${key}=auto`);
}

export async function unifiedDiff(
  checkoutPath: string,
  commits: CommitPair,
  signal?: AbortSignal,
): Promise<string> {
  for (const commit of [commits.baseCommit, commits.headCommit]) {
    if (!COMMIT_ID.test(commit)) {
      throw new TypeError(`'${commit}' is not a full commit id.`);
    }
  }

  const config = [...PINNED_CONFIG, ...(await driverBinaryOverrides(checkoutPath, signal))];

  const result = await runGitChecked(
    [
      ...config.flatMap((setting) => ['-c', setting]),
      'diff',
      ...PINNED_FLAGS,
      commits.baseCommit,
      commits.headCommit,
    ],
    { cwd: checkoutPath, signal },
  );

  assertUtf8Paths(result.stdoutBytes);

  return result.stdout;
}

const SECTION_START = Buffer.from('diff --git ');
const NEWLINE = 0x0a;

function assertUtf8Paths(diff: Buffer): void {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let start = 0;

  while (start < diff.length) {
    const end = diff.indexOf(NEWLINE, start);
    const line = diff.subarray(start, end === -1 ? diff.length : end);

    if (line.subarray(0, SECTION_START.length).equals(SECTION_START)) {
      try {
        decoder.decode(line);
      } catch {
        throw new GitError(
          GitErrorCode.gitFailed,
          'A changed file has a path that is not valid UTF-8, which DiffThread cannot analyse.',
          line.toString('utf8'),
        );
      }
    }

    start = end === -1 ? diff.length : end + 1;
  }
}
