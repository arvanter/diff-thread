import type { DiffHunk, FileDiff, SymbolChange } from '../types/index.js';
import type { ResolvedRepo } from './resolve-revisions.js';

export interface MapHunksToSymbolsOptions {
  resolved: ResolvedRepo;
  files: FileDiff[];
}

export interface MapHunksToSymbolsResult {
  changes: SymbolChange[];
  /** Hunks inside no declaration; they go to `bucketMechanical`. */
  unattributedHunks: DiffHunk[];
}

/** Attributes each hunk to its enclosing declaration and classifies the change. */
export function mapHunksToSymbols(
  _options: MapHunksToSymbolsOptions,
): Promise<MapHunksToSymbolsResult> {
  return Promise.reject(new Error('mapHunksToSymbols: not implemented'));
}
