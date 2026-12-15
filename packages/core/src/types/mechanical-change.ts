import type { DiffHunk } from './diff.js';

export const MechanicalReason = {
  lockfile: 'lockfile',
  generated: 'generated',
  renameOrMove: 'rename-or-move',
  config: 'config',
  formattingOnly: 'formatting-only',
  notInProject: 'not-in-project',
  outsideDeclarations: 'outside-declarations',
} as const;

export type MechanicalReason = (typeof MechanicalReason)[keyof typeof MechanicalReason];

/**
 * A changed file, or part of one, that is not shown in a story. One entry
 * per file and reason: a file whose hunks have different reasons has one
 * entry per reason. `filePath` is head-side (base-side for a deleted file),
 * repo-relative with forward slashes. A linked template or style file's
 * lines go with the class that links it; only slices no class claims get
 * an entry. `not-in-project` covers any file outside the program (non-code,
 * or code the tsconfig does not include); `outside-declarations` covers
 * lines no declaration owns, such as imports and re-exports. These two and
 * `formatting-only` can cover part of a file, so they list their lines in
 * `hunks`; the other reasons always cover the whole file.
 */
export interface MechanicalChange {
  repoId: string;
  filePath: string;
  reason: MechanicalReason;
  /** Base-side path, present on every entry for a renamed file. */
  oldFilePath?: string;
  /**
   * The changed lines this entry covers, as hunks or slices of hunks.
   * Present on every `formatting-only`, `outside-declarations` and
   * `not-in-project` entry and only there; empty when the entry stands for
   * a file diff with no hunks (an empty added file, a mode change, a
   * binary). Sorted by `newStart`,
   * then `oldStart`, `newLines` and `oldLines`.
   */
  hunks?: DiffHunk[];
}
