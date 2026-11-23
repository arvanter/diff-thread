import type { Edge, SymbolChange } from '../types/index.js';
import type { ResolvedRepo } from './resolve-revisions.js';

export interface BuildChangeGraphOptions {
  resolved: ResolvedRepo;
  changes: SymbolChange[];
}

export interface ChangeGraph {
  edges: Edge[];
  /** Unchanged symbols loaded for context; never diffed. */
  contextSymbols: SymbolChange[];
}

/** Resolves call and reference edges around the changed symbols. */
export function buildChangeGraph(_options: BuildChangeGraphOptions): Promise<ChangeGraph> {
  return Promise.reject(new Error('buildChangeGraph: not implemented'));
}
