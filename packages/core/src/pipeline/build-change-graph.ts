import type { Edge, SymbolChange, SymbolId } from '../types/index.js';
import type { LoadedProjects } from './load-projects.js';

export interface BuildChangeGraphOptions {
  projects: LoadedProjects;
  changes: SymbolChange[];
}

export interface ChangeGraph {
  edges: Edge[];
  /** Unchanged symbols loaded for context; never diffed. */
  contextSymbols: SymbolId[];
}

/** Resolves call and reference edges around the changed symbols. */
export function buildChangeGraph(_options: BuildChangeGraphOptions): Promise<ChangeGraph> {
  return Promise.reject(new Error('buildChangeGraph: not implemented'));
}
