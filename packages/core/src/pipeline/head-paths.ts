import { FileDiffStatus, type FileDiff } from '../types/index.js';

export function renamedPaths(files: readonly FileDiff[]): Map<string, string> {
  return new Map(
    files
      .filter((file) => file.status === FileDiffStatus.renamed)
      .map((file) => [file.oldPath, file.newPath]),
  );
}

export function headPaths(files: readonly FileDiff[]): (path: string) => string {
  const renamed = renamedPaths(files);

  return (path) => renamed.get(path) ?? path;
}
