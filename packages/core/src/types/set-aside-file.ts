import type { DiffHunk } from './diff.js';
import type { FileDiffStatus } from './file-diff.js';
import type { LeftOutReason } from './left-out-reason.js';

/**
 * A changed file whose changes the Walkthrough doesn't hold, or not all of
 * them: a test, a lockfile, a generated or config file, a file that was only
 * renamed, a binary, or a template or style file whose class is in one of
 * these. The Walkthrough names most of these files, but not all.
 */
export type SetAsideFile = {
  repoId: string;
  /** Head-side path, or base-side for a deleted file. Repo-relative, forward slashes. */
  filePath: string;
  /** Base-side path, present only when the file was renamed. */
  oldFilePath?: string;
  status: FileDiffStatus;
} & (
  | {
      /**
       * The file's whole diff, also when a story shows some of its lines.
       * Empty when no line changed, as in a pure rename.
       */
      hunks: DiffHunk[];
    }
  | { leftOut: LeftOutReason }
);
