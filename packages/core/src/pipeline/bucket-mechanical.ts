import type { FileDiff, MechanicalChange, SymbolChange, TestChange } from '../types/index.js';
import type { UnattributedHunk } from './map-hunks-to-symbols.js';

export interface BucketMechanicalOptions {
  repoId: string;
  /** Every changed file, including those with no hunks (pure renames, binaries). */
  files: FileDiff[];
  unattributedHunks: UnattributedHunk[];
  changes: SymbolChange[];
  formattingOnly: SymbolChange[];
}

export interface BucketMechanicalResult {
  mechanicalChanges: MechanicalChange[];
  testChanges: TestChange[];
}

/** Sorts changes that don't belong in a story into the mechanical and test buckets. */
export function bucketMechanical(_options: BucketMechanicalOptions): BucketMechanicalResult {
  throw new Error('bucketMechanical: not implemented');
}
