import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AnalysisAbortedError, type AnalyzeOptions } from '@diffthread/core';
import { HandledSignal } from '../src/cli-deps.js';
import { run } from '../src/program.js';
import { harness } from './helpers/cli-harness.js';
import { EMPTY_PACKAGE, EMPTY_WALKTHROUGH } from './helpers/empty-review.js';

const COMMANDS = [{ command: 'analyze' }, { command: 'view' }];

const SIGNALS = [
  { signal: HandledSignal.interrupt, code: 130 },
  { signal: HandledSignal.terminate, code: 143 },
];

type Analysis = (options: AnalyzeOptions) => Promise<void>;

let folder: string;

beforeAll(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), 'diffthread-commands-'));
  await writeFile(path.join(folder, 'index.html'), '<!doctype html><p>page</p>');
});

afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

function start(command: string, flags: string[], analysis: Analysis) {
  const cli = harness(
    async (options) => {
      await analysis(options);

      return EMPTY_WALKTHROUGH;
    },
    [],
    {
      pageFolder: folder,
      buildReviewPackage: async (options) => {
        await analysis(options);

        return EMPTY_PACKAGE;
      },
    },
  );

  return { cli, done: run(['node', 'diffthread', command, ...flags], cli.deps) };
}

function pausedAnalysis(whenAborted: 'goes on' | Error) {
  let begin!: () => void;
  let end!: () => void;
  const begun = new Promise<void>((resolve) => (begin = resolve));

  const analysis: Analysis = async ({ signal }) =>
    new Promise((resolve, reject) => {
      end = resolve;

      if (whenAborted !== 'goes on') {
        signal?.addEventListener('abort', () => reject(whenAborted));
      }

      begin();
    });

  return { analysis, begun, end: () => end() };
}

describe.each(COMMANDS)('diffthread $command: its analysis', ({ command }) => {
  it('gets the refs, the repo id and the project as given, the folder it runs in, and nothing for a flag left out', async () => {
    const seen: AnalyzeOptions[] = [];

    const stopHere: Analysis = async (options) => {
      seen.push(options);

      return Promise.reject(new Error('stop here'));
    };

    const all = ['--head', 'feature', '--repo-id', 'custom', '--project', 'web/tsconfig.app.json'];
    const { cli, done } = start(command, ['--base', 'main', ...all], stopHere);

    await done;
    await start(command, ['--base', 'main'], stopHere).done;

    expect(seen[0]?.vcs).toBe(cli.deps.vcs);
    expect(
      seen.map(({ repoRoot, baseRef, ...rest }) => ({
        repoRoot,
        baseRef,
        ...('headRef' in rest ? { headRef: rest.headRef } : {}),
        ...('repoId' in rest ? { repoId: rest.repoId } : {}),
        ...('project' in rest ? { project: rest.project } : {}),
      })),
    ).toStrictEqual([
      {
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        headRef: 'feature',
        repoId: 'custom',
        project: 'web/tsconfig.app.json',
      },
      { repoRoot: '/work/my-repo', baseRef: 'main' },
    ]);
  });

  it('does not start without a base ref', async () => {
    const { cli, done } = start(command, [], async () => undefined);

    await done;

    expect(cli.analyze).not.toHaveBeenCalled();
    expect(cli.buildReviewPackage).not.toHaveBeenCalled();
    expect(cli.out.stdout).toBe('');
    expect(cli.out.exitCode).toBe(1);
  });

  it('prints why it failed, with the causes, and exits 1 with no result and no browser', async () => {
    const failure = new Error('resolve failed', { cause: new Error('git not found') });
    const { cli, done } = start(command, ['--base', 'main'], async () => Promise.reject(failure));

    await done;

    expect(cli.out.stderr).toBe('diffthread: resolve failed (caused by: git not found)\n');
    expect(cli.out.stdout).toBe('');
    expect(cli.out.exitCode).toBe(1);
    expect(cli.openBrowser).not.toHaveBeenCalled();
    expect(cli.listeners()).toBe(0);
  });

  it.each(SIGNALS)(
    'is stopped by $signal, with exit code $code, no result and no browser',
    async ({ signal, code }) => {
      const { analysis, begun } = pausedAnalysis(new AnalysisAbortedError());
      const { cli, done } = start(command, ['--base', 'main'], analysis);

      await begun;
      cli.send(signal);
      await done;

      expect(cli.out.exitCode).toBe(code);
      expect(cli.out.exits).toEqual([]);
      expect(cli.out.stdout).toBe('');
      expect(cli.openBrowser).not.toHaveBeenCalled();
      expect(cli.listeners()).toBe(0);
    },
  );

  it('says that it is cleaning up after a signal, and how to leave at once', async () => {
    const { analysis, begun } = pausedAnalysis(new AnalysisAbortedError());
    const { cli, done } = start(command, ['--base', 'main'], analysis);

    await begun;
    cli.send(HandledSignal.terminate);
    await done;

    expect(cli.out.stderr).toBe(
      'diffthread: SIGTERM received, cleaning up (send it again to exit immediately)\n',
    );
  });

  it('prints a failure that comes while it is being stopped, and exits 1', async () => {
    const { analysis, begun } = pausedAnalysis(new Error('a checkout could not be removed'));
    const { cli, done } = start(command, ['--base', 'main'], analysis);

    await begun;
    cli.send(HandledSignal.interrupt);
    await done;

    expect(cli.out.stderr).toContain('diffthread: a checkout could not be removed\n');
    expect(cli.out.stdout).toBe('');
    expect(cli.out.exitCode).toBe(1);
  });

  it('counts an analysis that stopped without a signal as a failure', async () => {
    const { cli, done } = start(command, ['--base', 'main'], async () =>
      Promise.reject(new AnalysisAbortedError()),
    );

    await done;

    expect(cli.out.stdout).toBe('');
    expect(cli.out.exitCode).toBe(1);
  });

  it('is left at once on a second signal, with the exit code of that one', async () => {
    const { analysis, begun } = pausedAnalysis('goes on');
    const { cli } = start(command, ['--base', 'main'], analysis);

    await begun;
    cli.send(HandledSignal.interrupt);
    cli.send(HandledSignal.terminate);

    expect(cli.out.exits).toEqual([143]);
  });

  it('counts as stopped when it still ends well after the signal', async () => {
    const { analysis, begun, end } = pausedAnalysis('goes on');
    const { cli, done } = start(command, ['--base', 'main'], analysis);

    await begun;
    cli.send(HandledSignal.interrupt);
    end();
    await done;

    expect(cli.out.exitCode).toBe(130);
    expect(cli.out.stdout).toBe('');
    expect(cli.openBrowser).not.toHaveBeenCalled();
    expect(cli.listeners()).toBe(0);
  });
});
