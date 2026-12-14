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
 * repo-relative with forward slashes. A linked template or style file has
 * no entry of its own: its lines go with the class that links it.
 * `not-in-project` covers any file outside the program (non-code, or code
 * the tsconfig does not include); `outside-declarations` covers lines no
 * declaration owns, such as imports and re-exports.
 */
export interface MechanicalChange {
  repoId: string;
  filePath: string;
  reason: MechanicalReason;
  /** Base-side path, present on every entry for a renamed file. */
  oldFilePath?: string;
}
