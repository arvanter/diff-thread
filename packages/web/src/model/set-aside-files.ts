import { Side, changedLineNumbers, type DiffHunk, type SetAsideFile } from '@diffthread/core/types';
import { countChangedLines, type ChangedLines } from './changed-lines.js';
import { lookupBy } from './collections.js';
import { fileKey, type RepoFile } from './repo-files.js';

/**
 * Looks files up in the package's own list. One path can have two of them:
 * a file that was deleted, and another that was added in its place.
 */
export interface SetAsideFiles {
  /** Undefined when the package left out the content of a file at this path. */
  linesOf: (file: RepoFile) => ChangedLines | undefined;
  oldPathOf: (file: RepoFile) => string | undefined;
}

export function setAsideFiles(files: readonly SetAsideFile[]): SetAsideFiles {
  const filesAt = lookupBy(files, fileKey);

  return {
    linesOf: (file) => {
      const hunks = filesAt(fileKey(file)).map((entry) =>
        'hunks' in entry ? entry.hunks : undefined,
      );
      const known = hunks.filter((entry) => entry !== undefined);

      return known.length === hunks.length ? countChangedLines(known.flat()) : undefined;
    },
    oldPathOf: (file) =>
      filesAt(fileKey(file))
        .map(({ oldFilePath }) => oldFilePath)
        .find((oldFilePath) => oldFilePath !== undefined),
  };
}

function lineKeys(file: RepoFile, hunks: readonly DiffHunk[], side: Side): string[] {
  return hunks
    .flatMap((hunk) => changedLineNumbers(hunk)[side])
    .map((line) => `${fileKey(file)}:${side}:${String(line)}`);
}

export function countLinesNotIn(
  shown: readonly DiffHunk[],
): (file: SetAsideFile) => ChangedLines | undefined {
  const keys = new Set(
    shown.flatMap((hunk) => Object.values(Side).flatMap((side) => lineKeys(hunk, [hunk], side))),
  );

  return (file) => {
    if (!('hunks' in file)) {
      return undefined;
    }

    const countOn = (side: Side): number =>
      lineKeys(file, file.hunks, side).filter((key) => !keys.has(key)).length;

    return { added: countOn(Side.head), removed: countOn(Side.base) };
  };
}
