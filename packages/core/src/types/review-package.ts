import type { FileCode } from './file-code.js';
import type { SetAsideFile } from './set-aside-file.js';
import type { Walkthrough } from './walkthrough.js';

/**
 * A Walkthrough with the code it points at, so a page can show the change
 * without the repository. Same commits in, byte-identical JSON out.
 */
export interface ReviewPackage {
  walkthrough: Walkthrough;
  /**
   * The file of every symbol in `walkthrough.symbolRanges` and every file
   * their ranges name, each once. Sorted by `repoId`, then by head-side path
   * (base-side for a deleted file), by code point.
   */
  sources: FileCode[];
  /** Sorted by `filePath`, then base-side path, by code point; a deleted file comes before an added one. */
  setAside: SetAsideFile[];
}
