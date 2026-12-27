import { changedLineNumbers, type DiffHunk } from '@diffthread/core/types';

export interface ChangedLines {
  added: number;
  removed: number;
}

export const NO_LINES: ChangedLines = { added: 0, removed: 0 };

export function sumLines(parts: readonly ChangedLines[]): ChangedLines {
  return {
    added: parts.reduce((sum, { added }) => sum + added, 0),
    removed: parts.reduce((sum, { removed }) => sum + removed, 0),
  };
}

export function countChangedLines(hunks: readonly DiffHunk[]): ChangedLines {
  return sumLines(
    hunks.map(changedLineNumbers).map(({ base, head }) => ({
      added: head.length,
      removed: base.length,
    })),
  );
}
