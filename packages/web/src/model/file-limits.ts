import type { LeftOutReason } from '@diffthread/core/types';

/** What keeps the page from showing a whole file with every changed line marked. */
export const LimitKind = {
  oldText: 'old-text',
  newText: 'new-text',
  /** Which lines changed is left out, though the text is there. */
  changedLines: 'changed-lines',
  /** The package has the file's diff, and none of its text. */
  onlyDiff: 'only-diff',
  /** Both texts are there, but are not the same outside the changed lines. */
  mismatch: 'mismatch',
} as const;

export type LimitKind = (typeof LimitKind)[keyof typeof LimitKind];

export interface FileLimit {
  kind: LimitKind;
  reason?: LeftOutReason;
}

/** Whether a line that isn't marked as changed is certain not to have changed. */
export function areChangesKnown(limits: readonly FileLimit[]): boolean {
  return limits.every(({ kind }) => kind !== LimitKind.changedLines && kind !== LimitKind.mismatch);
}
