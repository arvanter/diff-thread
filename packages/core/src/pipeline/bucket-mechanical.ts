import type { DiffHunk, MechanicalChange, SymbolChange, TestChange } from '../types/index.js';

export interface BucketMechanicalOptions {
  repoId: string;
  unattributedHunks: DiffHunk[];
  changes: SymbolChange[];
}

export interface BucketMechanicalResult {
  mechanicalChanges: MechanicalChange[];
  testChanges: TestChange[];
}

/** Sorts changes that don't belong in a story into the mechanical and test buckets. */
export function bucketMechanical(_options: BucketMechanicalOptions): BucketMechanicalResult {
  throw new Error('bucketMechanical: not implemented');
}
