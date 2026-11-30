import { listConfigKeys } from './config-keys.js';
import type { CommitPair } from './resolve-refs.js';
import { runGit } from './run-git.js';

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

  return runGit(
    [
      ...config.flatMap((setting) => ['-c', setting]),
      'diff',
      ...PINNED_FLAGS,
      commits.baseCommit,
      commits.headCommit,
    ],
    { cwd: checkoutPath, signal },
  );
}
