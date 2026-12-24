import { FileDiffStatus, type FileDiff } from '../types/index.js';

export function renamedPaths(files: readonly FileDiff[]): Map<string, string> {
  return new Map(
    files
      .filter((file) => file.status === FileDiffStatus.renamed)
      .map((file) => [file.oldPath, file.newPath]),
  );
}

export function oldPaths(renamed: ReadonlyMap<string, string>): Map<string, string> {
  return new Map([...renamed].map(([oldPath, newPath]) => [newPath, oldPath]));
}

export function headPaths(files: readonly FileDiff[]): (path: string) => string {
  const renamed = renamedPaths(files);

  return (path) => renamed.get(path) ?? path;
}
