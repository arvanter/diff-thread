import type { SymbolId } from './symbol.js';

/**
 * An unchanged symbol loaded as context around the changed ones. At least
 * one distance is present: the hop at which it was loaded along outgoing
 * edges (what changed code uses) or incoming edges (what uses it). A
 * distance says how the symbol was loaded, not its shortest path in the graph.
 */
export interface ContextSymbol {
  symbol: SymbolId;
  outgoingDistance?: number;
  incomingDistance?: number;
  /**
   * 1-based line of the symbol's first declaration, counting `\n` only;
   * head side, or base side for a symbol that exists only in base.
   */
  line: number;
  /** Calls or uses, within two incoming hops, a symbol whose signature changed. */
  affectedBySignatureChange: boolean;
}
