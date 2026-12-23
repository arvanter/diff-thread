import { DiffLineMarker, type DiffHunk, type FileCode } from '@diffthread/core/types';
import { REPO } from './review-package.js';

export interface MarkedFile {
  source: FileCode;
  /** The lines from one index up to another, both included, as one hunk. */
  hunk: (from?: number, to?: number) => DiffHunk;
}

function startOf(linesBefore: number, count: number): number {
  return count === 0 ? linesBefore : linesBefore + 1;
}

/**
 * A file before and after a change, from its lines with a `DiffLineMarker` each. A file of added
 * lines only is a new one, and one of removed lines only a deleted one.
 */
export function markedFile(
  filePath: string,
  marked: readonly string[],
  { oldFilePath = filePath, lineEnd = '\n' } = {},
): MarkedFile {
  const without = (marker: DiffLineMarker, lines = marked): readonly string[] =>
    lines.filter((line) => !line.startsWith(marker));
  const textOf = (lines: readonly string[]): string =>
    lines.map((line) => `${line.slice(1)}${lineEnd}`).join('');
  const [old, now] = [without(DiffLineMarker.added), without(DiffLineMarker.removed)];

  return {
    source: {
      repoId: REPO,
      ...(old.length === 0 ? {} : { base: { filePath: oldFilePath, text: textOf(old) } }),
      ...(now.length === 0 ? {} : { head: { filePath, text: textOf(now) } }),
    },
    hunk: (from = 0, to = marked.length - 1) => {
      const before = marked.slice(0, from);
      const lines = marked.slice(from, to + 1);
      const oldLines = without(DiffLineMarker.added, lines).length;
      const newLines = without(DiffLineMarker.removed, lines).length;

      return {
        repoId: REPO,
        filePath,
        oldStart: startOf(without(DiffLineMarker.added, before).length, oldLines),
        oldLines,
        newStart: startOf(without(DiffLineMarker.removed, before).length, newLines),
        newLines,
        lines: lines.map((line) => `${line}${lineEnd.replace('\n', '')}`),
        oldNoNewlineAtEnd: false,
        newNoNewlineAtEnd: false,
      };
    },
  };
}
