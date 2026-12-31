import type * as ChildProcess from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GitError } from '../src/errors.js';
import { runNetworkGit } from '../src/network-git.js';
import {
  environmentToAsk,
  environmentToDownload,
  readSignInSettings,
  sshThatNeverAsks,
} from '../src/sign-in-settings.js';
import { refsAnswer, startGitServer, type GitServer } from './helpers/git-server.js';
import { makeRepo, makeTempDir, useGitConfig, type TestRepo } from './helpers/make-repo.js';

const spawned = vi.hoisted(() => [] as string[][]);

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof ChildProcess>();

  const spawn = (command: string, args: string[], options: ChildProcess.SpawnOptions) => {
    spawned.push([command, ...args]);

    return actual.spawn(command, args, options);
  };

  return { ...actual, spawn };
});

const COMMIT = 'a'.repeat(40);
const slashed = (path: string): string => path.replaceAll('\\', '/');

const undo: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const step of undo.splice(0).reverse()) {
    await step();
  }
});

async function serverThat(
  answer: (request: IncomingMessage, response: ServerResponse) => void,
): Promise<GitServer> {
  const server = await startGitServer(answer);

  undo.push(server.stop);

  return server;
}

async function repoWithRemote(address: string, globalConfig: string[] = []): Promise<TestRepo> {
  undo.push(await useGitConfig(globalConfig));
  const repo = await makeRepo();

  undo.push(repo.cleanup);
  await repo.git('remote', 'add', 'origin', address);

  return repo;
}

async function ask(repo: TestRepo, signal?: AbortSignal): Promise<string> {
  const settings = await readSignInSettings(repo.dir, 'origin');

  return runNetworkGit(['ls-remote', 'origin', 'HEAD'], {
    cwd: repo.dir,
    repo: 'example.com/acme/shop',
    env: environmentToAsk(settings),
    signal,
  });
}

async function failure(call: Promise<unknown>): Promise<GitError> {
  const error: unknown = await call.catch((thrown: unknown) => thrown);

  expect(error).toBeInstanceOf(GitError);

  return error as GitError;
}

describe('git over the network', { timeout: 60_000 }, () => {
  it('gives what git answers', async () => {
    const server = await serverThat((_request, response) => {
      response.setHeader('Content-Type', 'application/x-git-upload-pack-advertisement');
      response.end(refsAnswer('HEAD', COMMIT));
    });

    expect(await ask(await repoWithRemote(`${server.origin}/acme/shop.git`))).toBe(
      `${COMMIT}\tHEAD\n`,
    );
  });

  it.each([
    { what: 'a name that does not exist', address: 'http://nowhere.invalid/acme/shop.git' },
    { what: 'a port where nobody listens', address: 'http://127.0.0.1:1/acme/shop.git' },
  ])('says that the server cannot be reached for $what', async ({ address }) => {
    const { code, message } = await failure(ask(await repoWithRemote(address)));

    expect(code).toBe('remote-unreachable');
    expect(message).toMatch(/^Can't reach example\.com\/acme\/shop.*git says: .*\w/s);
  });

  it.each([{ status: 401 }, { status: 403 }, { status: 404 }])(
    'says that there is no access or no such repository for an answer $status',
    async ({ status }) => {
      const server = await serverThat((_request, response) => {
        response.writeHead(status, { 'WWW-Authenticate': 'Basic realm="git"' });
        response.end();
      });
      const { code, message } = await failure(
        ask(await repoWithRemote(`${server.origin}/acme/shop.git`)),
      );

      expect(code).toBe('no-access');
      expect(message).toMatch(/^No access to example\.com\/acme\/shop, or there is no such repo/);
      expect(message).toContain('git says: ');
    },
  );

  it('says only what git says for any other failure', async () => {
    const server = await serverThat((_request, response) => {
      response.writeHead(500);
      response.end();
    });
    const { code, message } = await failure(
      ask(await repoWithRemote(`${server.origin}/acme/shop.git`)),
    );

    expect(code).toBe('git-failed');
    expect(message).toMatch(/example\.com\/acme\/shop.*git says: .*500/);
  });

  it('keeps a password out of its messages and out of the arguments of its processes', async () => {
    const repo = await repoWithRemote('http://someone:secret@nowhere.invalid/acme/shop.git');

    spawned.length = 0;

    const settings = await readSignInSettings(repo.dir, 'origin');
    const calls = [environmentToAsk(settings), environmentToDownload(settings, 'empty')].map(
      async (env) =>
        failure(
          runNetworkGit(['ls-remote', 'origin'], { cwd: repo.dir, repo: 'nowhere.invalid', env }),
        ),
    );

    for (const { message, detail } of await Promise.all(calls)) {
      expect(`${message} ${detail ?? ''}`).not.toMatch(/secret|someone/);
    }

    expect(settings.address).toContain('secret');
    expect(spawned.length).toBeGreaterThanOrEqual(3);
    expect(spawned.flat().join(' ')).not.toContain('secret');
  });

  it('ends at once when it is stopped, with all that git had started', async () => {
    const server = await serverThat(() => undefined);
    const repo = await repoWithRemote(`${server.origin}/acme/shop.git`);
    const controller = new AbortController();
    const asked = ask(repo, controller.signal).catch((error: unknown) => error);

    await vi.waitFor(() => expect(server.requests).toHaveLength(1), 20_000);

    const stoppedAt = performance.now();

    controller.abort();
    expect(await asked).toMatchObject({ name: 'AbortError' });
    await server.closed(1);
    expect(performance.now() - stoppedAt).toBeLessThan(5000);
  });

  it('does not start when it was stopped before', async () => {
    const repo = await repoWithRemote('http://127.0.0.1:1/acme/shop.git');
    const settings = await readSignInSettings(repo.dir, 'origin');

    await expect(
      runNetworkGit(['ls-remote', 'origin'], {
        cwd: repo.dir,
        repo: 'x',
        env: environmentToAsk(settings),
        signal: AbortSignal.abort(),
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('signing in from the temporary repository', { timeout: 60_000 }, () => {
  function seenBy(server: GitServer): string[][] {
    return server.requests
      .splice(0)
      .map(({ method, url, rawHeaders }) => [method ?? '', url ?? '', ...rawHeaders]);
  }

  it('sends the same headers and asks the same helpers, once each, as in the reviewed repository', async () => {
    const server = await serverThat((request, response) => {
      if (request.headers.authorization === undefined) {
        response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="git"' });
        response.end();
      } else {
        response.setHeader('Content-Type', 'application/x-git-upload-pack-advertisement');
        response.end(refsAnswer('HEAD', COMMIT));
      }
    });
    const folder = await makeTempDir('sign-in');

    undo.push(async () => rm(folder, { recursive: true, force: true }));

    const log = slashed(join(folder, 'helpers.log'));
    const helper = (name: string, answer: string): string =>
      `"!f() { echo ${name} $1 >> '${log}'; ${answer} }; f"`;
    const included = join(folder, 'included');
    const repo = await repoWithRemote('shop:acme/shop.git', [
      '[http]',
      'extraHeader = X-Everywhere: global',
      `[http "${server.origin}/"]`,
      'extraHeader = X-Here: global',
      '[credential]',
      `helper = ${helper('global', '')}`,
      `[includeIf "gitdir/i:**/.git"]`,
      `path = ${slashed(included)}`,
      `[url "${server.origin}/"]`,
      'insteadOf = shop:',
    ]);

    await writeFile(
      included,
      [
        `[http "${server.origin}/"]`,
        'extraHeader = X-Here: included',
        'sslVerify',
        `[credential "${server.origin}"]`,
        `helper = ${helper('included', 'echo username=someone; echo password=secret;')}`,
        'useHttpPath = true',
        '',
      ].join('\n'),
    );
    await repo.git('config', 'http.extraHeader', 'X-Everywhere: own');

    const settings = await readSignInSettings(repo.dir, 'origin');
    const emptyConfig = join(folder, 'empty');
    const temporary = join(folder, 'temporary');

    await writeFile(emptyConfig, '');
    await repo.git('init', '--quiet', temporary);

    const list = async (cwd: string, env: Record<string, string>): Promise<string> =>
      runNetworkGit(['ls-remote', 'origin', 'HEAD'], { cwd, repo: 'shop', env });

    expect(await list(repo.dir, environmentToAsk(settings))).toBe(`${COMMIT}\tHEAD\n`);

    const requests = seenBy(server);
    const helpers = await readFile(log, 'utf8');

    await writeFile(log, '');
    expect(await list(temporary, environmentToDownload(settings, emptyConfig))).toBe(
      `${COMMIT}\tHEAD\n`,
    );

    expect(requests.flat().filter((text) => /^(global|included|own)$/.test(text))).not.toEqual([]);
    expect(helpers).toMatch(/global get\nincluded get\n/);
    expect(seenBy(server)).toEqual(requests);
    expect(await readFile(log, 'utf8')).toBe(helpers);
  });

  it('passes on the proxy of the remote', async () => {
    const proxy = await serverThat((_request, response) => {
      response.writeHead(404);
      response.end();
    });
    const repo = await repoWithRemote('http://nowhere.invalid/acme/shop.git');

    await repo.git('config', 'remote.origin.proxy', proxy.origin);

    const settings = await readSignInSettings(repo.dir, 'origin');
    const temporary = join(repo.dir, 'temporary');

    await repo.git('init', '--quiet', temporary);
    await failure(
      runNetworkGit(['ls-remote', 'origin'], {
        cwd: temporary,
        repo: 'shop',
        env: environmentToDownload(settings, 'empty'),
      }),
    );

    expect(proxy.requests[0]?.url).toContain('http://nowhere.invalid/acme/shop.git');
  });
});

describe('the ssh command that never asks', () => {
  it.each([
    { source: 'nothing is set', sources: { env: {} }, command: 'ssh -o BatchMode=yes' },
    {
      source: 'GIT_SSH is set',
      sources: { env: { GIT_SSH: "C:\\it's here\\ssh.exe" } },
      command: "'C:\\it'\\''s here\\ssh.exe' -o BatchMode=yes",
    },
    {
      source: 'core.sshCommand is set, before GIT_SSH',
      sources: { env: { GIT_SSH: 'other' }, configured: 'ssh -i ~/.ssh/work' },
      command: 'ssh -i ~/.ssh/work -o BatchMode=yes',
    },
    {
      source: 'GIT_SSH_COMMAND is set, before all others',
      sources: { env: { GIT_SSH_COMMAND: 'ssh -v', GIT_SSH: 'other' }, configured: 'ssh -i x' },
      command: 'ssh -v -o BatchMode=yes',
    },
    {
      source: 'it is one of PuTTY',
      sources: { env: { GIT_SSH: 'C:\\PuTTY\\plink.exe' } },
      command: "'C:\\PuTTY\\plink.exe' -batch",
    },
    {
      source: 'it is one of PuTTY in a command',
      sources: { env: { GIT_SSH_COMMAND: '"C:/Tools/TortoisePlink.exe" -v' } },
      command: '"C:/Tools/TortoisePlink.exe" -v -batch',
    },
    {
      source: 'the config says it is one of PuTTY',
      sources: { env: { GIT_SSH: 'my-ssh' }, variant: 'plink' },
      command: "'my-ssh' -batch",
    },
    {
      source: 'it takes no options',
      sources: { env: { GIT_SSH: 'my-ssh', GIT_SSH_VARIANT: 'simple' }, variant: 'ssh' },
      command: "'my-ssh'",
    },
  ])('when $source', ({ sources, command }) => {
    expect(sshThatNeverAsks(sources)).toBe(command);
  });
});
