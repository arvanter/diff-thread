import type { DiffHunk, MechanicalChange, TestChange } from '../../src/types/index.js';

function describeHunk(hunk: DiffHunk): string {
  return `-${String(hunk.oldStart)},${String(hunk.oldLines)} +${String(hunk.newStart)},${String(hunk.newLines)}`;
}

export function describeMechanical(entry: MechanicalChange): string {
  const from = entry.oldFilePath === undefined ? '' : ` from ${entry.oldFilePath}`;
  const lines = entry.hunks === undefined ? '' : ` [${entry.hunks.map(describeHunk).join(' ')}]`;

  return `${entry.filePath} ${entry.reason}${from}${lines}`;
}

export function describeTest(entry: TestChange): string {
  return entry.attached
    ? `${entry.filePath} -> ${entry.exercisesSymbol.filePath}#${entry.exercisesSymbol.qualifiedName}`
    : `${entry.filePath} unattached`;
}
