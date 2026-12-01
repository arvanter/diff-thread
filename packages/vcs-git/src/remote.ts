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

export async function readRemote(
  repoRoot: string,
  signal?: AbortSignal,
): Promise<RemoteRef | undefined> {
  const names = (await runGit(['remote'], { cwd: repoRoot, signal }))
    .split('\n')
    .map((name) => name.trim())
    .filter((name) => name !== '')
    .sort(compareCodePoints);
  const name = names.includes('origin') ? 'origin' : names[0];

  if (name === undefined) {
    return undefined;
  }

  const result = await runGitRaw(['remote', 'get-url', '--end-of-options', name], {
    cwd: repoRoot,
    signal,
  });

  return result.exitCode === 0 ? parseRemoteUrl(result.stdout) : undefined;
}
