import type { SymbolChange, SymbolId, Story } from '../types/index.js';
import type { ChangeGraph } from './build-change-graph.js';

export interface OrderStoriesOptions {
  entryPoints: SymbolId[];
  changes: SymbolChange[];
  graph: ChangeGraph;
}

/** Builds one story per entry point by walking outgoing call edges. */
export function orderStories(_options: OrderStoriesOptions): Story[] {
  throw new Error('orderStories: not implemented');
}
