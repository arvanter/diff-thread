import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AnalysisAbortedError,
  AnalysisStage,
  type AnalyzeOptions,
  type ReviewPackage,
} from '@diffthread/core';
import { HandledSignal } from '../src/cli-deps.js';
import { run } from '../src/program.js';
import { harness } from './helpers/cli-harness.js';
import { EMPTY_PACKAGE } from './helpers/empty-review.js';
import { getLocal, portIsFree, readLocal } from './helpers/local-server.js';

const ADDRESS_PATTERN = /^http:\/\/127\.0\.0\.1:(\d+)\/[A-Za-z0-9_-]{43}\/$/;
const OPENER_NOTE = 'could not open a browser';

let folder: string;

beforeAll(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), 'diffthread-view-'));
  await writeFile(path.join(folder, 'index.html'), '<!doctype html><p>page</p>');
});

afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

const argv = (...args: string[]): string[] => [
  'node',
  'diffthread',
  'view',
  '--base',
  'main',
  ...args,
];

const unusedAnalyze = async (): Promise<never> => Promise.reject(new Error('unused'));

async function waitUntil(check: () => boolean, what: string): Promise<void> {
  for (let waited = 0; waited < 3000; waited += 10) {
    if (check()) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  throw new Error(`timed out waiting for ${what}`);
}

function deferred(): { promise: Promise<void>; reject: (error: Error) => void } {
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((_resolve, rejectPromise) => {
    reject = rejectPromise;
  });

  return { promise, reject };
}

type Build = (options: AnalyzeOptions) => Promise<ReviewPackage>;

const emptyPackage: Build = async ({ signal }) =>
  signal?.aborted === true ? Promise.reject(new AnalysisAbortedError()) : EMPTY_PACKAGE;

function viewHarness(
  openBrowser: (url: string) => Promise<void> = async () => undefined,
  times: number[] = [],
  buildReviewPackage = emptyPackage,
) {
  return harness(unusedAnalyze, times, { pageFolder: folder, openBrowser, buildReviewPackage });
}

function analysisHarness(buildReviewPackage: Build) {
  return viewHarness(undefined, [], buildReviewPackage);
}

function portOf(address: string): number {
  return Number(ADDRESS_PATTERN.exec(address)?.[1]);
}

async function statusOf(address: string): Promise<number | undefined> {
  return (await getLocal(address)).status;
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setImmediate(resolve));
}

describe('diffthread view: the address and the browser', () => {
  it('prints only the address on stdout and opens that same address', async () => {
    const cli = viewHarness();
    const done = run(argv(), cli.deps);

    await waitUntil(() => cli.out.stdout !== '', 'the address');
    const address = cli.out.stdout.slice(0, -1);

    expect(address).toMatch(ADDRESS_PATTERN);
    expect(cli.out.stdout).toBe(`${address}\n`);
    expect(cli.openBrowser.mock.calls).toEqual([[address]]);

    cli.send(HandledSignal.interrupt);
    await done;
  });

  it('does not open a browser with --no-open', async () => {
    const cli = viewHarness();
    const done = run(argv('--no-open'), cli.deps);

    await waitUntil(() => cli.out.stdout !== '', 'the address');
    cli.send(HandledSignal.interrupt);
    await done;

    expect(cli.out.stdout).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/[A-Za-z0-9_-]{43}\/\n$/);
    expect(cli.openBrowser).not.toHaveBeenCalled();
  });

  it('keeps serving and adds a note when the browser opener fails at once', async () => {
    const cli = viewHarness(async () => Promise.reject(new Error('no browser found')));
    const done = run(argv(), cli.deps);

    await waitUntil(() => cli.out.stderr.includes(OPENER_NOTE), 'the opener note');
    const address = cli.out.stdout.slice(0, -1);

    expect(cli.out.stderr).toContain('no browser found');
    expect(await statusOf(address)).toBe(200);

    cli.send(HandledSignal.interrupt);
    await done;

    expect(cli.out.exitCode).toBeUndefined();
  });

  it('prints no note for an opener that fails once stopping has begun', async () => {
    const opener = deferred();
    const cli = viewHarness(async () => opener.promise);
    const done = run(argv(), cli.deps);

    await waitUntil(() => cli.out.stdout !== '', 'the address');
    cli.send(HandledSignal.interrupt);
    opener.reject(new Error('opener ended late'));
    await done;
    await flush();

    expect(cli.out.stderr).not.toContain(OPENER_NOTE);
  });

  it('prints no note for an opener that fails after 10 seconds', async () => {
    const opener = deferred();
    const cli = viewHarness(async () => opener.promise, [0, 10_001]);
    const done = run(argv(), cli.deps);

    await waitUntil(() => cli.out.stdout !== '', 'the address');
    opener.reject(new Error('opener ended late'));
    await flush();
    cli.send(HandledSignal.interrupt);
    await done;

    expect(cli.out.stderr).not.toContain(OPENER_NOTE);
  });
});

describe('diffthread view: stopping', () => {
  it('ends without an error exit code on SIGINT or SIGTERM, frees the port and leaves no listener', async () => {
    for (const signal of Object.values(HandledSignal)) {
      const cli = viewHarness();
      const done = run(argv('--no-open'), cli.deps);

      await waitUntil(() => cli.out.stdout !== '', 'the address');
      const port = portOf(cli.out.stdout.slice(0, -1));

      cli.send(signal);
      await done;

      expect({ signal, exitCode: cli.out.exitCode, exits: cli.out.exits }).toEqual({
        signal,
        exitCode: undefined,
        exits: [],
      });
      expect(cli.listeners()).toBe(0);
      expect(await portIsFree(port)).toBe(true);
    }
  });

  it('exits 130 on a signal while the page’s files are read, before the analysis', async () => {
    const cli = viewHarness();
    const done = run(argv(), cli.deps);

    cli.send(HandledSignal.interrupt);
    await done;

    expect(cli.out.stdout).toBe('');
    expect(cli.openBrowser).not.toHaveBeenCalled();
    expect(cli.out.exitCode).toBe(130);
    expect(cli.listeners()).toBe(0);
  });

  it('ends with code 0, no address and no browser on a signal between the analysis and the server', async () => {
    const cli = analysisHarness(async () => ({
      ...EMPTY_PACKAGE,
      get sources() {
        cli.send(HandledSignal.interrupt);

        return [];
      },
    }));

    await run(argv(), cli.deps);

    expect(cli.out.stdout).toBe('');
    expect(cli.openBrowser).not.toHaveBeenCalled();
    expect(cli.out.exitCode).toBeUndefined();
    expect(cli.listeners()).toBe(0);
  });

  it('exits at once with code 0 when stopped while the browser opener is still running', async () => {
    const opener = deferred();
    const cli = viewHarness(async () => opener.promise);
    const done = run(argv(), cli.deps);

    await waitUntil(() => cli.out.stdout !== '', 'the address');
    const port = portOf(cli.out.stdout.slice(0, -1));

    cli.send(HandledSignal.interrupt);
    await done;

    expect(cli.out.exits).toEqual([0]);
    expect(cli.out.exitCode).toBeUndefined();
    expect(cli.listeners()).toBe(0);
    expect(await portIsFree(port)).toBe(true);
  });

  it('exits 1 with a message and leaves no listener when the page is missing', async () => {
    const cli = harness(unusedAnalyze, [], { pageFolder: path.join(folder, 'absent') });

    await run(argv(), cli.deps);

    expect(cli.out.stderr).toMatch(/^diffthread: the page is missing from this installation/);
    expect(cli.out.stdout).toBe('');
    expect(cli.out.exitCode).toBe(1);
    expect(cli.listeners()).toBe(0);
    expect(cli.buildReviewPackage).not.toHaveBeenCalled();
  });
});

describe('diffthread view: the analysis', () => {
  it('says on stderr what it is doing, then prints the address, the only thing on stdout', async () => {
    const cli = analysisHarness(async ({ onStage }) => {
      for (const stage of Object.values(AnalysisStage)) {
        onStage?.(stage);
      }

      return EMPTY_PACKAGE;
    });
    const done = run(argv('--no-open'), cli.deps);

    await waitUntil(() => cli.out.stderr.includes('Ctrl-C'), 'the last line');
    cli.send(HandledSignal.interrupt);
    await done;

    expect(cli.out.printed).toEqual([
      'stderr: diffthread: getting the code before and after the change\n',
      'stderr: diffthread: reading the code\n',
      'stderr: diffthread: following what uses what\n',
      'stderr: diffthread: collecting the code to show\n',
      expect.stringMatching(/^stdout: http:\/\/127\.0\.0\.1:\d+\/[A-Za-z0-9_-]{43}\/\n$/),
      'stderr: diffthread: serving the review page; press Ctrl-C to stop\n',
    ]);
  });
});

describe('diffthread view: the review package', () => {
  const PACKAGE_FILE = 'review-package.json';
  const found: ReviewPackage = {
    ...EMPTY_PACKAGE,
    sources: [{ repoId: 'my-repo', head: { filePath: 'src/é.ts', text: '</script>\u2028\n' } }],
  };

  async function whileServing(check: (address: string) => Promise<void>): Promise<void> {
    const cli = analysisHarness(async () => found);
    const done = run(argv('--no-open'), cli.deps);

    await waitUntil(() => cli.out.stdout !== '', 'the address');

    try {
      await check(cli.out.stdout.slice(0, -1));
    } finally {
      cli.send(HandledSignal.interrupt);
      await done;
    }
  }

  it('is served next to the page as the JSON the analysis gave, for no browser to store', async () => {
    await whileServing(async (address) => {
      const { status, headers, body } = await readLocal(`${address}${PACKAGE_FILE}`);

      expect(status).toBe(200);
      expect(body).toBe(JSON.stringify(found));
      expect(headers).toMatchObject({
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      expect(Object.keys(headers).filter((name) => name.startsWith('access-control'))).toEqual([]);
    });
  });

  it('is refused without the key, with another key, and for another Host or Origin', async () => {
    await whileServing(async (address) => {
      const { origin, port } = new URL(address);
      const url = `${address}${PACKAGE_FILE}`;
      const answers = await Promise.all([
        readLocal(`${origin}/${PACKAGE_FILE}`),
        readLocal(`${origin}/${'A'.repeat(43)}/${PACKAGE_FILE}`),
        readLocal(url, { Host: `localhost:${port}` }),
        readLocal(url, { Origin: 'http://example.com' }),
        readLocal(url, { Origin: 'null' }),
      ]);

      expect(answers.map(({ status, body }) => [status, body])).toEqual(
        answers.map(() => [403, '']),
      );
    });
  });

  it('fails before the analysis when the page has a file of its name', async () => {
    const pageFolder = await mkdtemp(path.join(os.tmpdir(), 'diffthread-clash-'));

    try {
      await writeFile(path.join(pageFolder, 'index.html'), '<!doctype html>');
      await writeFile(path.join(pageFolder, PACKAGE_FILE), '{}');

      const cli = harness(unusedAnalyze, [], { pageFolder });

      await run(argv(), cli.deps);

      expect(cli.out.stderr).toContain(`${PACKAGE_FILE} is the name of the review package`);
      expect(cli.out.exitCode).toBe(1);
      expect(cli.buildReviewPackage).not.toHaveBeenCalled();
    } finally {
      await rm(pageFolder, { recursive: true, force: true });
    }
  });
});
