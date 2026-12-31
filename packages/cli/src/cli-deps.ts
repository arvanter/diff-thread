import type { analyze, buildReviewPackage } from '@diffthread/core';
import type { EditorOutcome, EditorPlace } from './open-in-editor.js';
import type { AdapterWithRoot } from './remember-root.js';
import type { TerminalHost } from './terminal-host.js';

export const HandledSignal = { interrupt: 'SIGINT', terminate: 'SIGTERM' } as const;
export type HandledSignal = (typeof HandledSignal)[keyof typeof HandledSignal];

export interface SignalHost {
  on: (signal: HandledSignal, listener: () => void) => void;
  off: (signal: HandledSignal, listener: () => void) => void;
  exit: (code: number) => void;
}

export interface CliDeps extends AdapterWithRoot {
  analyze: typeof analyze;
  buildReviewPackage: typeof buildReviewPackage;
  cwd: () => string;
  /** A monotonic clock in milliseconds, read for `--timings` and to time the browser opener of `view`. */
  now: () => number;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  terminal: TerminalHost;
  signals: SignalHost;
  setExitCode: (code: number) => void;
  pageFolder: string;
  /** Opens an address in the default browser; rejects when the opener fails. */
  openBrowser: (url: string) => Promise<void>;
  /** Opens a file at a line in the reviewer's editor, and says how that went. */
  openInEditor: (place: EditorPlace) => Promise<EditorOutcome>;
}
