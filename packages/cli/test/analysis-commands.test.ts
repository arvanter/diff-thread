import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AnalysisAbortedError, type AnalyzeOptions } from '@diffthread/core';
import type { FindRevisionsOptions, FoundRevisions, RevisionsAdapter } from '@diffthread/vcs-git';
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

type Find = (options: FindRevisionsOptions) => Promise<FoundRevisions>;

interface Answers {
  analysis: Analysis;
  findRevisions: Find;
}

const findsNothing: Find = async () => Promise.reject(new Error('unused'));

function start(command: string, flags: string[], analysis: Analysis) {
  return startFinding(command, flags, { analysis, findRevisions: findsNothing });
}

function startFinding(command: string, flags: string[], { analysis, findRevisions }: Answers) {
  const cli = harness(
    async (options) => {
      await analysis(options);

      return EMPTY_WALKTHROUGH;
    },
    [],
    {
      pageFolder: folder,
      findRevisions,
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

const FOUND_ADAPTER: RevisionsAdapter = {
  resolveRevisions: async () => Promise.reject(new Error('unused')),
  getUnifiedDiff: async () => Promise.reject(new Error('unused')),
};

const foundAs =
  (headRef: string): Find =>
  async () =>
    Promise.resolve({
      repoRoot: '/work/my-repo',
      baseRef: 'origin/main',
      headRef,
      adapter: FOUND_ADAPTER,
    });

const FORMS = [
  { form: 'a word', flags: ['feat/x'], asked: { what: 'feat/x' } },
  {
    form: 'a word and --base',
    flags: ['7', '--base', 'dev'],
    asked: { what: '7', baseRef: 'dev' },
  },
  { form: '--head alone', flags: ['--head', 'feat/x'], asked: { headRef: 'feat/x' } },
  { form: 'nothing', flags: [], asked: {} },
];

const stopHere = async (): Promise<never> => Promise.reject(new Error('stop here'));

describe.each(COMMANDS)('diffthread $command: one word', ({ command }) => {
  it.each(FORMS)(
    'with $form it finds what to compare, says it, and only then analyses it',
    async ({ flags, asked }) => {
      const seen: { options: AnalyzeOptions; stderr: string }[] = [];
      const { cli, done } = startFinding(command, flags, {
        analysis: async (options) => {
          seen.push({ options, stderr: cli.out.stderr });

          return stopHere();
        },
        findRevisions: foundAs('feat/x'),
      });

      await done;

      const { signal, ...question } = cli.findRevisions.mock.calls[0]?.[0] ?? { repoRoot: '' };

      expect(question).toStrictEqual({ repoRoot: '/work/my-repo', ...asked });
      expect(signal).toBeInstanceOf(AbortSignal);
      expect(seen[0]?.stderr).toBe('diffthread: opening feat/x, compared with origin/main\n');
      expect(seen[0]?.options.vcs).toBe(FOUND_ADAPTER);
      expect(seen[0]?.options).toMatchObject({ baseRef: 'origin/main', headRef: 'feat/x' });
      expect(cli.out.stdout).toBe('');
    },
  );

  it('with --base and no word it looks nothing up and says nothing new', async () => {
    const { cli, done } = start(command, ['--base', 'main', '--head', 'feat/x'], stopHere);

    await done;

    expect(cli.findRevisions).not.toHaveBeenCalled();
    expect(cli.out.stderr).toBe('diffthread: stop here\n');
  });

  it('writes control characters in a name so that the terminal does not follow them', async () => {
    const { cli, done } = startFinding(command, ['x'], {
      analysis: stopHere,
      findRevisions: foundAs('feat/\u001b[2Jx'),
    });

    await done;

    expect(cli.out.stderr).toContain('opening feat/\\x1b[2Jx, compared');
  });

  it.each([
    { what: 'a word together with --head', flags: ['feat/x', '--head', 'feat/y'] },
    { what: 'a second word', flags: ['feat/x', 'feat/y'] },
  ])('refuses $what', async ({ flags }) => {
    const { cli, done } = startFinding(command, flags, {
      analysis: async () => undefined,
      findRevisions: foundAs('feat/x'),
    });

    await done;

    expect(cli.findRevisions).not.toHaveBeenCalled();
    expect(cli.analyze).not.toHaveBeenCalled();
    expect(cli.buildReviewPackage).not.toHaveBeenCalled();
    expect(cli.out.exitCode).toBe(1);
  });

  it('is stopped by Ctrl-C also when git fails because of it', async () => {
    let fail!: () => void;
    const begun = new Promise<void>((begin) => {
      fail = begin;
    });
    const { cli, done } = startFinding(command, ['feat/x'], {
      analysis: async () => undefined,
      findRevisions: async ({ signal }) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(new Error('git rev-list failed')));
          fail();
        }),
    });

    await begun;
    cli.send(HandledSignal.interrupt);
    await done;

    expect(cli.out.exitCode).toBe(130);
    expect(cli.out.stderr).not.toContain('git rev-list failed');
  });

  it('is stopped by Ctrl-C while it looks up what to compare', async () => {
    let begin!: () => void;
    const begun = new Promise<void>((resolve) => (begin = resolve));
    const { cli, done } = startFinding(command, ['feat/x'], {
      analysis: async () => undefined,
      findRevisions: async ({ signal }) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
          );
          begin();
        }),
    });

    await begun;
    cli.send(HandledSignal.interrupt);
    await done;

    expect(cli.out.exitCode).toBe(130);
    expect(cli.out.stdout).toBe('');
    expect(cli.out.stderr).not.toContain('opening');
    expect(cli.analyze).not.toHaveBeenCalled();
    expect(cli.buildReviewPackage).not.toHaveBeenCalled();
    expect(cli.listeners()).toBe(0);
  });

  it('says which project it chose and how many changed files are not in it', async () => {
    const tellsOf = (otherChangedFiles: number) =>
      startFinding(command, ['feat/x'], {
        analysis: async ({ onProject }) => {
          onProject?.({ project: 'web/\u001b[2Jt.json', changedFiles: 3, otherChangedFiles });

          return stopHere();
        },
        findRevisions: foundAs('feat/x'),
      });
    const [all, one, more] = [tellsOf(0), tellsOf(1), tellsOf(8)];

    await Promise.all([all.done, one.done, more.done]);

    expect(all.cli.out.stderr).toContain('diffthread: using the project web/\\x1b[2Jt.json\n');
    expect(one.cli.out.stderr).toContain('t.json; 1 other changed code file is not in it\n');
    expect(more.cli.out.stderr).toContain('t.json; 8 other changed code files are not in it\n');
    expect(all.cli.out.stdout).toBe('');
  });

  it('says the project that was given next to what it compares', async () => {
    const { cli, done } = startFinding(command, ['feat/x', '--project', 'web/tsconfig.json'], {
      analysis: stopHere,
      findRevisions: foundAs('feat/x'),
    });

    await done;

    expect(cli.out.stderr).toBe(
      [
        'diffthread: opening feat/x, compared with origin/main',
        'diffthread: using the project web/tsconfig.json',
        'diffthread: stop here',
        '',
      ].join('\n'),
    );
  });
});
