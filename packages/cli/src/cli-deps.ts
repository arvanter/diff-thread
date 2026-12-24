import type { analyze, buildReviewPackage, VcsAdapter } from '@diffthread/core';

export const HandledSignal = { interrupt: 'SIGINT', terminate: 'SIGTERM' } as const;
export type HandledSignal = (typeof HandledSignal)[keyof typeof HandledSignal];

export interface SignalHost {
  on: (signal: HandledSignal, listener: () => void) => void;
  off: (signal: HandledSignal, listener: () => void) => void;
  exit: (code: number) => void;
}

export interface CliDeps {
  analyze: typeof analyze;
  buildReviewPackage: typeof buildReviewPackage;
  vcs: VcsAdapter;
  cwd: () => string;
  /** A monotonic clock in milliseconds, read for `--timings` and to time the browser opener of `view`. */
  now: () => number;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  signals: SignalHost;
  setExitCode: (code: number) => void;
  pageFolder: string;
  /** Opens an address in the default browser; rejects when the opener fails. */
  openBrowser: (url: string) => Promise<void>;
}
