import { EventEmitter } from 'node:events';
import { vi } from 'vitest';
import type { AnalyzeOptions, Walkthrough } from '@diffthread/core';
import { HandledSignal, type CliDeps } from '../../src/cli-deps.js';

export function harness(
  analyzeImpl: (options: AnalyzeOptions) => Promise<Walkthrough>,
  times: number[] = [],
  overrides: Partial<Pick<CliDeps, 'pageFolder' | 'openBrowser'>> = {},
) {
  const emitter = new EventEmitter();
  const out = {
    stdout: '',
    stderr: '',
    exitCode: undefined as number | undefined,
    exits: [] as number[],
  };
  const analyze = vi.fn(analyzeImpl);
  const openBrowser = vi.fn(overrides.openBrowser ?? (async () => undefined));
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
    pageFolder: overrides.pageFolder ?? '/no/page/folder',
    openBrowser,
  };

  const send = (signal: HandledSignal): void => {
    emitter.emit(signal);
  };

  const listeners = (): number =>
    Object.values(HandledSignal).reduce(
      (count, signal) => count + emitter.listenerCount(signal),
      0,
    );

  return { deps, out, analyze, openBrowser, send, listeners };
}
