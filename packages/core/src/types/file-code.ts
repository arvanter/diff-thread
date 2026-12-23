import type { LeftOutReason } from './left-out-reason.js';

/** A file on one side: its text, or why the text is not there. */
export type SideCode = {
  /** The file's repo-relative path on this side, with forward slashes. */
  filePath: string;
} & (
  | {
      /** The whole file, with the line endings it is committed with, without a byte-order mark. */
      text: string;
    }
  | { leftOut: LeftOutReason }
);

/** One file before and after the change. A side is there when the file exists on it; at least one is. */
export interface FileCode {
  repoId: string;
  base?: SideCode;
  head?: SideCode;
}
