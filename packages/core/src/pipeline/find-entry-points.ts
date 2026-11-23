import type { SymbolChange, SymbolId } from '../types/index.js';
import type { ChangeGraph } from './build-change-graph.js';

export interface FindEntryPointsOptions {
  changes: SymbolChange[];
  graph: ChangeGraph;
}

/** Changed symbols that no other changed symbol calls, in story order. */
export function findEntryPoints(_options: FindEntryPointsOptions): SymbolId[] {
  throw new Error('findEntryPoints: not implemented');
}
