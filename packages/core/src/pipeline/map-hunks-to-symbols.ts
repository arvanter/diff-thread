import type { DiffHunk, SymbolChange } from '../types/index.js';
import type { ResolvedRepo } from './resolve-revisions.js';

export interface MapHunksToSymbolsOptions {
  revisions: ResolvedRepo;
  /** Structured hunks for every changed file between base and head, as produced by `parse-diff`. */
  hunks: DiffHunk[];
}

export interface MapHunksToSymbolsResult {
  changes: SymbolChange[];
  /**
   * Hunks that could not be attributed to any declaration (e.g. import
   * lines, whitespace-only hunks, or files with parse errors). These feed
   * `bucket-mechanical` rather than being dropped.
   */
  unattributedHunks: DiffHunk[];
}

/**
 * Stage 2 of the analysis pipeline.
 *
 * For each hunk, finds the innermost enclosing declaration (function,
 * method, class, interface, type alias, enum, or exported variable) in
 * both the base and head ASTs, and classifies the change as added,
 * removed, modified, or signature-changed. "Signature-changed" means the
 * declaration's public type (parameters, return type, exported shape)
 * differs, not just its body — this distinction matters downstream because
 * `build-change-graph` treats a signature change as something that may
 * also affect every unchanged caller.
 *
 * Not yet implemented — stubbed for M1 scaffolding.
 */
export async function mapHunksToSymbols(
  _options: MapHunksToSymbolsOptions,
): Promise<MapHunksToSymbolsResult> {
  throw new Error('mapHunksToSymbols: not implemented');
}
