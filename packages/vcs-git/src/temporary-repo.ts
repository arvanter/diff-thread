import { mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { listConfigKeys, PARTIAL_CLONE_KEYS } from './config-keys.js';
import { runNetworkGit } from './network-git.js';
import type { CommitPair, RefContext } from './resolve-refs.js';
import { runGit } from './run-git.js';
import { DOWNLOAD_REMOTE, environmentToDownload, type SignInSettings } from './sign-in-settings.js';
import { REMOVE_RETRIES } from './worktree-admin.js';
import {
  checkOutBoth,
  lockReason,
  makeCheckoutRoot,
  orCleanUp,
  OWNER_FILE,
  pathsIn,
  retryableCleanup,
  type Checkouts,
} from './worktrees.js';

export interface Download {
  repo: string;
  signIn: SignInSettings;
  refspecs: readonly string[];
  borrowed: string | undefined;
}

export async function objectsToBorrow({
  repoRoot,
  signal,
}: RefContext): Promise<string | undefined> {
  const options = { cwd: repoRoot, signal };
  const isShallow = await runGit(['rev-parse', '--is-shallow-repository'], options);
  const partial = await listConfigKeys(repoRoot, PARTIAL_CLONE_KEYS, signal);

  if (isShallow.trim() === 'true' || partial.length > 0) {
    return undefined;
  }

  const folder = await runGit(
    ['rev-parse', '--path-format=absolute', '--git-path', 'objects'],
    options,
  );

  return folder.replace(/\r?\n$/, '');
}

async function makeRepo(
  root: string,
  { repo, signIn, refspecs, borrowed }: Download,
  signal?: AbortSignal,
): Promise<string> {
  const { hooksPath } = pathsIn(root);
  const path = join(root, 'repo');
  const emptyConfig = join(root, 'no-settings');

  await writeFile(join(root, OWNER_FILE), lockReason(basename(root)));
  await writeFile(emptyConfig, '');
  await mkdir(hooksPath);

  const env = environmentToDownload(signIn, emptyConfig);

  await runGit(
    ['init', '--quiet', '--template=', '--object-format=sha1', '--initial-branch=main', path],
    { cwd: root, signal, env },
  );

  if (borrowed !== undefined) {
    const info = join(path, '.git', 'objects', 'info');

    await mkdir(info, { recursive: true });
    await writeFile(join(info, 'alternates'), `${JSON.stringify(borrowed)}\n`);
  }

  await runNetworkGit(
    [
      ...['-c', `core.hooksPath=${hooksPath}`, 'fetch', '--quiet', '--no-tags'],
      ...['--no-write-fetch-head', '--no-auto-maintenance', '--no-recurse-submodules'],
      ...[DOWNLOAD_REMOTE, ...refspecs],
    ],
    { cwd: path, repo, env, signal },
  );

  return path;
}

export async function checkOutDownloaded(
  download: Download,
  choose: (context: RefContext) => Promise<CommitPair>,
  signal?: AbortSignal,
): Promise<Checkouts & CommitPair> {
  const root = await makeCheckoutRoot();
  const { basePath, headPath } = pathsIn(root);
  const cleanup = retryableCleanup(() => rm(root, REMOVE_RETRIES));

  return orCleanUp(root, cleanup, async () => {
    const repoRoot = await makeRepo(root, download, signal);
    const { baseCommit, headCommit } = await choose({ repoRoot, signal });

    await checkOutBoth({ repoRoot, root }, { baseCommit, headCommit }, signal);

    return { baseCommit, headCommit, basePath, headPath, cleanup };
  });
}
