import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { vi } from 'vitest';
import type { AnalyzeOptions, Walkthrough } from '@diffthread/core';
import { HandledSignal, type CliDeps } from '../../src/cli-deps.js';
import { rememberRoot } from '../../src/remember-root.js';

type Overrides = Partial<
  Pick<
    CliDeps,
    | 'pageFolder'
    | 'openBrowser'
    | 'openInEditor'
    | 'buildReviewPackage'
    | 'vcs'
    | 'findRevisions'
    | 'cwd'
    | 'terminal'
  >
>;

const FOLDER = '/work/my-repo';

const unused = async (): Promise<never> => Promise.reject(new Error('unused'));

const DEFAULTS = {
  pageFolder: '/no/page/folder',
  openBrowser: async () => undefined,
  openInEditor: unused,
  buildReviewPackage: unused,
  findRevisions: unused,
  cwd: () => FOLDER,
  terminal: { input: new PassThrough(), window: () => undefined },
} satisfies Overrides;

export function harness(
  analyzeImpl: (options: AnalyzeOptions) => Promise<Walkthrough>,
  times: number[] = [],
  overrides: Overrides = {},
) {
  const emitter = new EventEmitter();
  const out = {
    stdout: '',
    stderr: '',
    exitCode: undefined as number | undefined,
    exits: [] as number[],
    printed: [] as string[],
  };
  const chosen = { ...DEFAULTS, ...overrides };
  const { pageFolder, cwd, terminal } = chosen;
  const analyze = vi.fn(analyzeImpl);
  const buildReviewPackage = vi.fn(chosen.buildReviewPackage);
  const openBrowser = vi.fn(chosen.openBrowser);
  const openInEditor = vi.fn(chosen.openInEditor);
  const findRevisions = vi.fn(chosen.findRevisions);
  const adapter = rememberRoot(
    overrides.vcs ?? { resolveRevisions: unused, getUnifiedDiff: unused },
    findRevisions,
  );
  const deps: CliDeps = {
    analyze,
    buildReviewPackage,
    ...adapter,
    ...(overrides.vcs === undefined ? { repoRoot: () => FOLDER } : {}),
    cwd,
    now: () => times.shift() ?? 0,
    stdout: (text) => {
      out.stdout += text;
      out.printed.push(`stdout: ${text}`);
    },
    stderr: (text) => {
      out.stderr += text;
      out.printed.push(`stderr: ${text}`);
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
    pageFolder,
    openBrowser,
    openInEditor,
    terminal,
  };

  const send = (signal: HandledSignal): void => {
    emitter.emit(signal);
  };

  const listeners = (): number =>
    Object.values(HandledSignal).reduce(
      (count, signal) => count + emitter.listenerCount(signal),
      0,
    );

  return {
    deps,
    out,
    analyze,
    buildReviewPackage,
    findRevisions,
    openBrowser,
    openInEditor,
    send,
    listeners,
  };
}
