import type { ContextSymbol } from './context-symbol.js';
import type { Edge } from './edge.js';
import type { FrontierEntry } from './frontier.js';

/**
 * The unchanged code around the change, shared by every story. Each
 * unchanged symbol appears once in `symbols`; every resolved edge endpoint
 * anywhere in the Walkthrough is a changed symbol or listed in `symbols`.
 */
export interface ContextGraph {
  /** Sorted by `symbolIdToKey`, by code point. */
  symbols: ContextSymbol[];
  /**
   * Resolved edges whose two ends are both unchanged. Sorted by `from`,
   * then `to`, then kind.
   */
  edges: Edge[];
  /** Sorted by `symbolIdToKey`, by code point. */
  frontier: FrontierEntry[];
}
