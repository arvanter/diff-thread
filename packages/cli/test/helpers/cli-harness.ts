import { EventEmitter } from 'node:events';
import { vi } from 'vitest';
import type { AnalyzeOptions, ReviewPackage, Walkthrough } from '@diffthread/core';
import { HandledSignal, type CliDeps } from '../../src/cli-deps.js';
import { rememberRoot } from '../../src/remember-root.js';

type Overrides = Partial<
  Pick<
    CliDeps,
    'pageFolder' | 'openBrowser' | 'openInEditor' | 'buildReviewPackage' | 'vcs' | 'cwd'
  >
>;

const FOLDER = '/work/my-repo';

const unusedPackage = async (): Promise<ReviewPackage> => Promise.reject(new Error('unused'));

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
  const analyze = vi.fn(analyzeImpl);
  const buildReviewPackage = vi.fn(overrides.buildReviewPackage ?? unusedPackage);
  const openBrowser = vi.fn(overrides.openBrowser ?? (async () => undefined));
  const openInEditor = vi.fn(
    overrides.openInEditor ?? (async () => Promise.reject(new Error('unused'))),
  );
  const adapter = rememberRoot(
    overrides.vcs ?? {
      resolveRevisions: async () => Promise.reject(new Error('unused')),
      getUnifiedDiff: async () => Promise.reject(new Error('unused')),
    },
  );
  const deps: CliDeps = {
    analyze,
    buildReviewPackage,
    ...adapter,
    ...(overrides.vcs === undefined ? { repoRoot: () => FOLDER } : {}),
    cwd: overrides.cwd ?? (() => FOLDER),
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
    pageFolder: overrides.pageFolder ?? '/no/page/folder',
    openBrowser,
    openInEditor,
  };

  const send = (signal: HandledSignal): void => {
    emitter.emit(signal);
  };

  const listeners = (): number =>
    Object.values(HandledSignal).reduce(
      (count, signal) => count + emitter.listenerCount(signal),
      0,
    );

  return { deps, out, analyze, buildReviewPackage, openBrowser, openInEditor, send, listeners };
}
