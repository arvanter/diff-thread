import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import {
  AnalysisAbortedError,
  AnalysisStage,
  type AnalyzeOptions,
  type Walkthrough,
} from '@diffthread/core';
import { formatAsJson } from '../src/format-json.js';
import { formatAsText } from '../src/format-text.js';
import { describeError, run, type CliDeps, type HandledSignal } from '../src/program.js';

const WALKTHROUGH: Walkthrough = {
  schemaVersion: '0.11.0',
  repos: [{ id: 'my-repo' }],
  stories: [],
  mechanicalChanges: [],
  testChanges: [],
  context: { symbols: [], edges: [], frontier: [] },
  unresolvedEdges: [],
  unclassifiedChanges: [],
  metadata: {
    baseRef: 'main',
    headRef: 'HEAD',
    baseCommit: 'a',
    headCommit: 'b',
    project: 'tsconfig.json',
    warnings: [],
  },
};

function harness(
  analyzeImpl: (options: AnalyzeOptions) => Promise<Walkthrough>,
  times: number[] = [],
) {
  const emitter = new EventEmitter();
  const out = {
    stdout: '',
    stderr: '',
    exitCode: undefined as number | undefined,
    exits: [] as number[],
  };
  const analyze = vi.fn(analyzeImpl);
  const deps: CliDeps = {
    analyze,
    vcs: {
      resolveRevisions: async () => Promise.reject(new Error('unused')),
      getUnifiedDiff: async () => Promise.reject(new Error('unused')),
    },
    cwd: () => '/work/my-repo',
    now: () => times.shift() ?? 0,
    stdout: (text) => {
      out.stdout += text;
    },
    stderr: (text) => {
      out.stderr += text;
    },
    signals: {
      on: (signal, listener) => emitter.on(signal, listener),
      off: (signal, listener) => emitter.off(signal, listener),
      exit: (code) => {
        out.exits.push(code);
      },
    },
    setExitCode: (code) => {
      out.exitCode = code;
    },
  };

  const send = (signal: HandledSignal): void => {
    emitter.emit(signal);
  };

  const listeners = (): number =>
    emitter.listenerCount('SIGINT') + emitter.listenerCount('SIGTERM');

  return { deps, out, analyze, send, listeners };
}

const argv = (...args: string[]): string[] => ['node', 'diffthread', 'analyze', ...args];

function waitForAbort(started: () => void) {
  return async (options: AnalyzeOptions): Promise<Walkthrough> =>
    new Promise((_resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new AnalysisAbortedError()));
      started();
    });
}

describe('cli analyze', () => {
  it('passes --base, --head, --repo-id, --project and the cwd to analyze()', async () => {
    const cli = harness(async () => WALKTHROUGH);

    await run(
      argv(
        '--base',
        'main',
        '--head',
        'feature',
        '--repo-id',
        'custom',
        '--project',
        'apps/web/tsconfig.app.json',
        '--json',
      ),
      cli.deps,
    );

    expect(cli.analyze).toHaveBeenCalledWith(
      expect.objectContaining({
        vcs: cli.deps.vcs,
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        headRef: 'feature',
        repoId: 'custom',
        project: 'apps/web/tsconfig.app.json',
      }),
    );
    expect(JSON.parse(cli.out.stdout)).toEqual(WALKTHROUGH);
    expect(cli.out.exitCode).toBeUndefined();
  });

  it('omits headRef, repoId and project when the flags are absent', async () => {
    const cli = harness(async () => WALKTHROUGH);

    await run(argv('--base', 'main', '--json'), cli.deps);

    const options = cli.analyze.mock.calls[0]?.[0];

    expect(options).not.toHaveProperty('headRef');
    expect(options).not.toHaveProperty('repoId');
    expect(options).not.toHaveProperty('project');
  });

  it('prints a project loading error and exits 1', async () => {
    const cli = harness(async () =>
      Promise.reject(new Error('apps/x/tsconfig.json not found in base')),
    );

    await run(argv('--base', 'main', '--project', 'apps/x/tsconfig.json'), cli.deps);

    expect(cli.out.stderr).toBe('diffthread: apps/x/tsconfig.json not found in base\n');
    expect(cli.out.stdout).toBe('');
    expect(cli.out.exitCode).toBe(1);
  });

  it('writes diagnostics to stderr, not stdout', async () => {
    const cli = harness(async (options) => {
      options.onDiagnostic?.('uncommitted changes are not included');

      return WALKTHROUGH;
    });

    await run(argv('--base', 'main', '--json'), cli.deps);

    expect(cli.out.stderr).toBe('diffthread: uncommitted changes are not included\n');
    expect(cli.out.stdout).not.toContain('uncommitted');
  });

  it('prints errors with their cause chain and exits 1', async () => {
    const cli = harness(async () =>
      Promise.reject(new Error('resolve failed', { cause: new Error('git not found') })),
    );

    await run(argv('--base', 'main'), cli.deps);

    expect(cli.out.stderr).toBe('diffthread: resolve failed (caused by: git not found)\n');
    expect(cli.out.exitCode).toBe(1);
  });

  it.each([
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ] as const)('%s aborts analysis and exits %i', async (signal, code) => {
    let started!: () => void;
    const running = new Promise<void>((resolve) => (started = resolve));
    const cli = harness(waitForAbort(() => started()));

    const done = run(argv('--base', 'main'), cli.deps);

    await running;
    cli.send(signal);
    await done;

    expect(cli.out.exitCode).toBe(code);
    expect(cli.out.stdout).toBe('');
    expect(cli.out.exits).toEqual([]);
  });

  it('a second signal exits immediately with its own code', async () => {
    let started!: () => void;
    const running = new Promise<void>((resolve) => (started = resolve));
    const cli = harness(async () => {
      started();

      return new Promise<Walkthrough>(() => undefined);
    });

    void run(argv('--base', 'main'), cli.deps);
    await running;
    cli.send('SIGINT');
    cli.send('SIGTERM');

    expect(cli.out.exits).toEqual([143]);
  });

  it('removes its signal handlers once analysis is done', async () => {
    const cli = harness(async () => WALKTHROUGH);

    await run(argv('--base', 'main', '--json'), cli.deps);
    expect(cli.listeners()).toBe(0);
  });
});

describe('describeError', () => {
  it('renders a plain error', () => {
    expect(describeError(new Error('boom'))).toBe('boom');
  });

  it('renders nested causes', () => {
    const error = new Error('a', { cause: new Error('b', { cause: 'c' }) });

    expect(describeError(error)).toBe('a (caused by: b (caused by: c))');
  });
});

const STAGE_TIMES = [0, 1, 3, 6, 10, 15, 21, 28, 36, 45, 55.4];

async function reportingEveryStage(options: AnalyzeOptions): Promise<Walkthrough> {
  for (const stage of Object.values(AnalysisStage)) {
    options.onStage?.(stage);
  }

  return WALKTHROUGH;
}

describe('cli output and timings', () => {
  it('prints the readable text by default and the JSON with --json', async () => {
    const text = harness(async () => WALKTHROUGH);
    const json = harness(async () => WALKTHROUGH);

    await run(argv('--base', 'main'), text.deps);
    await run(argv('--base', 'main', '--json'), json.deps);

    expect(text.out.stdout).toBe(formatAsText(WALKTHROUGH));
    expect(json.out.stdout).toBe(formatAsJson(WALKTHROUGH));
    expect(text.out.exitCode).toBeUndefined();
  });

  it('prints how long each stage took to stderr with --timings', async () => {
    const cli = harness(reportingEveryStage, [...STAGE_TIMES]);

    await run(argv('--base', 'main', '--timings'), cli.deps);

    expect(cli.out.stderr).toBe(
      [
        'resolve-revisions 1',
        'get-unified-diff 2',
        'parse-diff 3',
        'load-projects 4',
        'map-hunks-to-symbols 5',
        'bucket-mechanical 6',
        'build-change-graph 7',
        'find-entry-points 8',
        'order-stories 9',
        'cleanup 10',
      ]
        .map((line) => `diffthread: timing ${line} ms\n`)
        .join(''),
    );
  });

  it('leaves stdout byte-identical with and without --timings, for text and JSON', async () => {
    for (const format of [[], ['--json']]) {
      const plain = harness(reportingEveryStage);
      const timed = harness(reportingEveryStage, [...STAGE_TIMES]);

      await run(argv('--base', 'main', ...format), plain.deps);
      await run(argv('--base', 'main', '--timings', ...format), timed.deps);

      expect(timed.out.stdout).toBe(plain.out.stdout);
    }
  });

  it('passes no onStage and prints nothing to stderr without --timings', async () => {
    const cli = harness(reportingEveryStage);

    await run(argv('--base', 'main'), cli.deps);

    expect(cli.analyze.mock.calls[0]?.[0]).not.toHaveProperty('onStage');
    expect(cli.out.stderr).toBe('');
  });

  it('prints no timings when the analysis fails', async () => {
    const cli = harness(
      async (options) => {
        options.onStage?.(AnalysisStage.resolveRevisions);

        return Promise.reject(new Error('bad ref'));
      },
      [...STAGE_TIMES],
    );

    await run(argv('--base', 'main', '--timings'), cli.deps);

    expect(cli.out.stderr).toBe('diffthread: bad ref\n');
    expect(cli.out.exitCode).toBe(1);
  });
});
