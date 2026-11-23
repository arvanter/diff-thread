import type { SymbolId } from './symbol.js';

export type EdgeKind = 'call' | 'reference' | 'type-usage';

/**
 * A directed relationship between two symbols. A call or reference that
 * can't be resolved statically has `resolved: false` and a `reason`, and
 * also appears in `Walkthrough.unresolvedEdges`.
 */
export type Edge =
  | {
      resolved: true;
      from: SymbolId;
      to: SymbolId;
      kind: EdgeKind;
    }
  | {
      resolved: false;
      from: SymbolId;
      /** What the call looked like, e.g. `this.handler(...)`. */
      toHint: string;
      kind: EdgeKind;
      reason: string;
    };
