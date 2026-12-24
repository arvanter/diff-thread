import {
  changedLineNumbers,
  FileDiffStatus,
  Side,
  type DiffHunk,
  type FileDiff,
} from '../types/index.js';
import { compareCodePoints } from '../util/index.js';

export function pathOf(file: FileDiff): string {
  return file.status === FileDiffStatus.deleted ? file.oldPath : file.newPath;
}

const STATUS_RANK: Readonly<Record<FileDiffStatus, number>> = {
  [FileDiffStatus.deleted]: 0,
  [FileDiffStatus.added]: 1,
  [FileDiffStatus.modified]: 2,
  [FileDiffStatus.renamed]: 3,
};

export function compareFileDiffs(left: FileDiff, right: FileDiff): number {
  return (
    compareCodePoints(pathOf(left), pathOf(right)) ||
    compareCodePoints(left.oldPath, right.oldPath) ||
    STATUS_RANK[left.status] - STATUS_RANK[right.status]
  );
}

export function lineKeys(hunks: readonly DiffHunk[]): string[] {
  return hunks.flatMap((hunk) => {
    const { base, head } = changedLineNumbers(hunk);

    return [
      ...base.map((line) => `${hunk.filePath}\n${Side.base}\n${String(line)}`),
      ...head.map((line) => `${hunk.filePath}\n${Side.head}\n${String(line)}`),
    ];
  });
}

export function describeLineKey(key: string): string {
  const [path = '', side = '', line = ''] = key.split('\n');

  return `${path}: ${side} line ${line}`;
}
