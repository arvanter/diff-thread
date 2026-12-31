import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AnalysisAbortedError,
  AnalysisStage,
  type AnalyzeOptions,
  type ReviewPackage,
  type VcsAdapter,
} from '@diffthread/core';
import { HandledSignal, type CliDeps } from '../src/cli-deps.js';
import { EditorAnswer } from '../src/editor-requests.js';
import { EditorOutcome } from '../src/open-in-editor.js';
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

  it('writes the note on one line, with the control characters of the reason escaped', async () => {
    const cli = viewHarness(async () => Promise.reject(new Error('no \u001b[31mbrowser\nfound')));
    const done = run(argv(), cli.deps);

    await waitUntil(() => cli.out.stderr.includes(OPENER_NOTE), 'the opener note');
    cli.send(HandledSignal.interrupt);
    await done;

    expect(cli.out.stderr).toContain(`${OPENER_NOTE} (no \\x1b[31mbrowser\\nfound); open`);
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
      'stderr: diffthread: following what references what\n',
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

describe('diffthread view: opening the editor', () => {
  let repo: string;

  beforeAll(async () => {
    repo = await realpath(await mkdtemp(path.join(os.tmpdir(), 'diffthread-reviewed-')));
    await mkdir(path.join(repo, 'src'));
    await mkdir(path.join(repo, 'docs'));
    await writeFile(path.join(repo, 'src', 'a.ts'), 'one\ntwo\n');
  });

  afterAll(async () => {
    await rm(repo, { recursive: true, force: true });
  });

  const reviewed: ReviewPackage = {
    ...EMPTY_PACKAGE,
    sources: [{ repoId: 'my-repo', head: { filePath: 'src/a.ts', text: 'one\ntwo\n' } }],
  };

  /** Like git, finds the top of the repository from a folder inside it. */
  function vcsOf(): VcsAdapter {
    return {
      resolveRevisions: async () =>
        Promise.resolve({
          repoRoot: repo,
          headRef: 'HEAD',
          baseCommit: 'a',
          headCommit: 'b',
          basePath: '/checkout/base',
          headPath: '/checkout/head',
          hasUncommittedChanges: false,
          cleanup: async () => Promise.resolve(),
        }),
      getUnifiedDiff: async () => Promise.resolve(''),
    };
  }

  function editorHarness(open: CliDeps['openInEditor']) {
    return harness(unusedAnalyze, [], {
      pageFolder: folder,
      openInEditor: open,
      vcs: vcsOf(),
      cwd: () => path.join(repo, 'docs'),
      buildReviewPackage: async ({ vcs, repoRoot, baseRef }) => {
        await vcs.resolveRevisions({ repoRoot, baseRef });

        return reviewed;
      },
    });
  }

  async function press(address: string): Promise<string> {
    const { origin } = new URL(address);

    return (await readLocal(`${address}editor/0/2`, { Origin: origin }, 'POST')).body;
  }

  it('opens a file of the repository that was analysed, also from a folder inside it', async () => {
    const cli = editorHarness(async () => Promise.resolve(EditorOutcome.opened));
    const done = run(argv('--no-open'), cli.deps);

    await waitUntil(() => cli.out.stdout !== '', 'the address');

    expect(await press(cli.out.stdout.slice(0, -1))).toBe(JSON.stringify(EditorAnswer.opened));
    expect(cli.openInEditor.mock.calls).toEqual([
      [{ path: path.join(repo, 'src', 'a.ts'), line: 2 }],
    ]);

    cli.send(HandledSignal.interrupt);
    await done;
  });

  it('goes on after an editor that fails, with only the address on stdout', async () => {
    const cli = editorHarness(async () => Promise.reject(new Error('broken')));
    const done = run(argv('--no-open'), cli.deps);

    await waitUntil(() => cli.out.stdout !== '', 'the address');
    const address = cli.out.stdout.slice(0, -1);

    expect(await press(address)).toBe(JSON.stringify(EditorAnswer.failed));
    expect(await statusOf(address)).toBe(200);
    expect(cli.out.stdout).toBe(`${address}\n`);

    cli.send(HandledSignal.interrupt);
    await done;

    expect(cli.out.exitCode).toBeUndefined();
  });

  it('ends on Ctrl-C while an editor is still being started', async () => {
    const cli = editorHarness(async () => new Promise(() => undefined));
    const done = run(argv('--no-open'), cli.deps);

    await waitUntil(() => cli.out.stdout !== '', 'the address');
    const pressed = press(cli.out.stdout.slice(0, -1)).catch(() => 'closed');

    await waitUntil(() => cli.openInEditor.mock.calls.length > 0, 'the editor');
    cli.send(HandledSignal.interrupt);
    await done;

    expect(await pressed).toBe('closed');
    expect(cli.listeners()).toBe(0);
  });

  it('says in no answer where the repository is', async () => {
    const cli = editorHarness(async () => Promise.resolve(EditorOutcome.opened));
    const done = run(argv('--no-open'), cli.deps);

    await waitUntil(() => cli.out.stdout !== '', 'the address');
    const address = cli.out.stdout.slice(0, -1);

    for (const name of ['', 'review-package.json', 'editor', 'editor/9']) {
      const answer = await readLocal(`${address}${name}`);

      expect(JSON.stringify(answer)).not.toContain(path.basename(repo));
    }

    expect(await press(address)).not.toContain(path.basename(repo));

    cli.send(HandledSignal.interrupt);
    await done;
  });
});
