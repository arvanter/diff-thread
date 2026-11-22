import type { DiffHunk, MechanicalChange, SymbolChange, TestChange } from '../types/index.js';

export interface BucketMechanicalOptions {
  repoId: string;
  /** Hunks that mapHunksToSymbols could not attribute to any declaration. */
  unattributedHunks: DiffHunk[];
  /** All symbol changes, so test files can be matched to the symbol they exercise. */
  changes: SymbolChange[];
}

export interface BucketMechanicalResult {
  mechanicalChanges: MechanicalChange[];
  testChanges: TestChange[];
}

/**
 * Stage 6 of the analysis pipeline.
 *
 * Classifies changed files that should not form their own story step:
 * lockfiles, generated files, pure renames/moves, formatting-only changes,
 * and config go into `mechanicalChanges`. Test files are attached to the
 * `Step` whose symbol they exercise when that can be determined (e.g. by
 * import analysis or naming convention), and left as `{ attached: false }`
 * in `testChanges` otherwise — never silently dropped either way.
 *
 * Not yet implemented — stubbed for M1 scaffolding.
 */
export function bucketMechanical(_options: BucketMechanicalOptions): BucketMechanicalResult {
  throw new Error('bucketMechanical: not implemented');
}
