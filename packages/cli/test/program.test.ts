import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { AnalysisAbortedError, type AnalyzeOptions, type Walkthrough } from '@diffthread/core';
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

function harness(analyzeImpl: (options: AnalyzeOptions) => Promise<Walkthrough>) {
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
    const h = harness(async () => WALKTHROUGH);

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
      h.deps,
    );

    expect(h.analyze).toHaveBeenCalledWith(
      expect.objectContaining({
        vcs: h.deps.vcs,
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        headRef: 'feature',
        repoId: 'custom',
        project: 'apps/web/tsconfig.app.json',
      }),
    );
    expect(JSON.parse(h.out.stdout)).toEqual(WALKTHROUGH);
    expect(h.out.exitCode).toBeUndefined();
  });

  it('omits headRef, repoId and project when the flags are absent', async () => {
    const h = harness(async () => WALKTHROUGH);

    await run(argv('--base', 'main', '--json'), h.deps);

    const options = h.analyze.mock.calls[0]?.[0];

    expect(options).not.toHaveProperty('headRef');
    expect(options).not.toHaveProperty('repoId');
    expect(options).not.toHaveProperty('project');
  });

  it('prints a project loading error and exits 1', async () => {
    const h = harness(async () =>
      Promise.reject(new Error('apps/x/tsconfig.json not found in base')),
    );

    await run(argv('--base', 'main', '--project', 'apps/x/tsconfig.json'), h.deps);

    expect(h.out.stderr).toBe('diffthread: apps/x/tsconfig.json not found in base\n');
    expect(h.out.stdout).toBe('');
    expect(h.out.exitCode).toBe(1);
  });

  it('writes diagnostics to stderr, not stdout', async () => {
    const h = harness(async (options) => {
      options.onDiagnostic?.('uncommitted changes are not included');

      return WALKTHROUGH;
    });

    await run(argv('--base', 'main', '--json'), h.deps);

    expect(h.out.stderr).toBe('diffthread: uncommitted changes are not included\n');
    expect(h.out.stdout).not.toContain('uncommitted');
  });

  it('prints errors with their cause chain and exits 1', async () => {
    const h = harness(async () =>
      Promise.reject(new Error('resolve failed', { cause: new Error('git not found') })),
    );

    await run(argv('--base', 'main'), h.deps);

    expect(h.out.stderr).toBe('diffthread: resolve failed (caused by: git not found)\n');
    expect(h.out.exitCode).toBe(1);
  });

  it.each([
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ] as const)('%s aborts analysis and exits %i', async (signal, code) => {
    let started!: () => void;
    const running = new Promise<void>((resolve) => (started = resolve));
    const h = harness(waitForAbort(() => started()));

    const done = run(argv('--base', 'main'), h.deps);

    await running;
    h.send(signal);
    await done;

    expect(h.out.exitCode).toBe(code);
    expect(h.out.stdout).toBe('');
    expect(h.out.exits).toEqual([]);
  });

  it('a second signal exits immediately with its own code', async () => {
    let started!: () => void;
    const running = new Promise<void>((resolve) => (started = resolve));
    const h = harness(async () => {
      started();

      return new Promise<Walkthrough>(() => undefined);
    });

    void run(argv('--base', 'main'), h.deps);
    await running;
    h.send('SIGINT');
    h.send('SIGTERM');

    expect(h.out.exits).toEqual([143]);
  });

  it('removes its signal handlers once analysis is done', async () => {
    const h = harness(async () => WALKTHROUGH);

    await run(argv('--base', 'main', '--json'), h.deps);
    expect(h.listeners()).toBe(0);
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
