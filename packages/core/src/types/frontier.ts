import type { SymbolId } from './symbol.js';

/** Why some of a symbol's neighbours were not loaded. */
export const FrontierReason = {
  /** The neighbours are past the hop limit (3 outgoing, 2 incoming). */
  depthLimit: 'depth-limit',
  /** More callers than the per-symbol caller cap. */
  callerCap: 'caller-cap',
  /** The total number of context symbols was reached. */
  totalCap: 'total-cap',
} as const;

export type FrontierReason = (typeof FrontierReason)[keyof typeof FrontierReason];

/** A changed or context symbol where loading stopped: some of its neighbours are not in the Walkthrough. */
export interface FrontierEntry {
  symbol: SymbolId;
  /** Sorted by code point. */
  reasons: FrontierReason[];
  /** As `ContextSymbol.line`. */
  line: number;
  /** Callers past the caller cap that have no edge in the Walkthrough; present only when `reasons` includes `caller-cap`. */
  hiddenCallers?: number;
}
