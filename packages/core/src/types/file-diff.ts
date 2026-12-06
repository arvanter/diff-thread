import type { DiffHunk } from './diff.js';

export const FileDiffStatus = {
  added: 'added',
  deleted: 'deleted',
  modified: 'modified',
  renamed: 'renamed',
} as const;

export type FileDiffStatus = (typeof FileDiffStatus)[keyof typeof FileDiffStatus];

/**
 * One changed file, including changes with no hunks (pure renames,
 * binaries, empty files, mode-only changes, which are `modified`). Paths are
 * repo-relative with forward slashes; `oldPath` and `newPath` differ only
 * when `status` is `renamed`. Symlinks and submodules are text: a symlink's
 * content is its target path, a submodule's is a `Subproject commit <sha>` line.
 */
export interface FileDiff {
  repoId: string;
  oldPath: string;
  newPath: string;
  status: FileDiffStatus;
  /** When true, `hunks` is empty. */
  binary: boolean;
  hunks: DiffHunk[];
}
