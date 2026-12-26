import type { ReviewPackage } from '@diffthread/core/types';

/** What the reviewer's own copy of a file is, next to the code that is reviewed. */
export const FileState = {
  same: 'same',
  differs: 'differs',
  /** Gone, or not to be read. */
  missing: 'missing',
  /** A link to a place that is not in the repository. */
  outside: 'outside',
} as const;

export type FileState = (typeof FileState)[keyof typeof FileState];

export const OpenAnswer = {
  opened: 'opened',
  /** The editor isn't one that can be given a line. */
  openedWithoutLine: 'opened-without-line',
  /** The editor opened a file that differs from the reviewed one. */
  openedOther: 'opened-other',
  missing: FileState.missing,
  outside: FileState.outside,
  noEditor: 'no-editor',
  /** The editor that was found needs a terminal of its own. */
  inTerminal: 'in-terminal',
  failed: 'failed',
  /** An editor is being started already. */
  busy: 'busy',
} as const;

export type OpenAnswer = (typeof OpenAnswer)[keyof typeof OpenAnswer];

export interface EditorPlace {
  /** The index of the file in the package's `sources`. */
  number: number;
  line: number;
}

/**
 * What the page needs from the program that shows it. Each rejects with a `NoAnswerError` when
 * nothing answers or it refuses, and with any other error for a broken answer.
 */
export interface ReviewHost {
  loadPackage: () => Promise<ReviewPackage>;
  /** In the order of the package's `sources`; null for a file that can't be opened. */
  lookAtFiles: () => Promise<readonly (FileState | null)[]>;
  openInEditor: (place: EditorPlace) => Promise<OpenAnswer>;
}

export class NoAnswerError extends Error {
  override name = 'NoAnswerError';
}

/** Something answers, but not to this page or not to what it asks. */
export class RefusedError extends NoAnswerError {
  override name = 'RefusedError';
}
