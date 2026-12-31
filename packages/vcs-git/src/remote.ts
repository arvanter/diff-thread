import { compareCodePoints } from './compare-code-points.js';
import { runGit, runGitRaw } from './run-git.js';

export interface RemoteRef {
  url: string;
  id: string;
}

const NETWORK_SCHEMES = new Set(['ssh', 'git', 'http', 'https', 'git+ssh', 'ssh+git']);
const SCHEME_URL = /^([a-z][a-z0-9+.-]*):\/\/(?:[^/]*@)?([^/?#]*)([^?#]*)/i;
const HOST_PORT = /^(\[[^\]]*\]|[^:]*)(?::\d*)?$/;
const SCP_URL = /^(?:[^/]*@)?([^:/@]{2,}):(.*)$/;

interface RemoteParts {
  url: string;
  host: string;
  path: string;
}

function remoteId(host: string, path: string): string | undefined {
  const cleanPath = path
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.git$/, '');
  const cleanHost = host.replace(/^\[|\]$/g, '').toLowerCase();

  return cleanHost === '' || cleanPath === '' ? undefined : `${cleanHost}/${cleanPath}`;
}

function schemeParts(url: string): RemoteParts | undefined {
  const match = SCHEME_URL.exec(url);

  if (match === null) {
    return undefined;
  }

  const [, scheme = '', authority = '', path = ''] = match;
  const host = HOST_PORT.exec(authority)?.[1];

  return NETWORK_SCHEMES.has(scheme.toLowerCase()) && host !== undefined
    ? { url: `${scheme}://${authority}${path}`, host, path }
    : undefined;
}

function scpParts(url: string): RemoteParts | undefined {
  const match = url.includes('://') ? null : SCP_URL.exec(url);

  if (match === null) {
    return undefined;
  }

  const [, host = '', path = ''] = match;

  return { url: `${host}:${path}`, host, path };
}

export function parseRemoteUrl(configured: string): RemoteRef | undefined {
  const url = configured.trim();
  const parts = schemeParts(url) ?? scpParts(url);
  const id = parts === undefined ? undefined : remoteId(parts.host, parts.path);

  return parts === undefined || id === undefined ? undefined : { url: parts.url, id };
}

async function remoteNames(repoRoot: string, signal?: AbortSignal): Promise<string[]> {
  return (await runGit(['remote'], { cwd: repoRoot, signal }))
    .split('\n')
    .map((name) => name.trim())
    .filter((name) => name !== '')
    .sort(compareCodePoints);
}

export interface Remote {
  name: string;
  addresses: readonly RemoteRef[];
}

export async function readAddresses(
  repoRoot: string,
  name: string,
  signal?: AbortSignal,
): Promise<Remote> {
  const options = { cwd: repoRoot, signal };
  const used = await runGitRaw(['remote', 'get-url', '--end-of-options', name], options);
  const written = await runGitRaw(['config', '-z', '--get-all', `remote.${name}.url`], options);
  const addresses = [used.stdout, written.stdout.split('\0')[0] ?? '']
    .map(parseRemoteUrl)
    .filter((address) => address !== undefined);

  return { name, addresses };
}

export async function readRemotes(repoRoot: string, signal?: AbortSignal): Promise<Remote[]> {
  const remotes: Remote[] = [];

  for (const name of await remoteNames(repoRoot, signal)) {
    remotes.push(await readAddresses(repoRoot, name, signal));
  }

  return remotes;
}

export async function firstRemote(
  repoRoot: string,
  signal?: AbortSignal,
): Promise<string | undefined> {
  const names = await remoteNames(repoRoot, signal);

  return names.includes('origin') ? 'origin' : names[0];
}

export async function readRemote(
  repoRoot: string,
  signal?: AbortSignal,
): Promise<RemoteRef | undefined> {
  const name = await firstRemote(repoRoot, signal);

  if (name === undefined) {
    return undefined;
  }

  const result = await runGitRaw(['remote', 'get-url', '--end-of-options', name], {
    cwd: repoRoot,
    signal,
  });

  return result.exitCode === 0 ? parseRemoteUrl(result.stdout) : undefined;
}
