import type { SymbolId } from './symbol.js';

/** The kind of relationship an Edge records between two symbols. */
export type EdgeKind = 'call' | 'reference' | 'type-usage';

/**
 * A directed relationship between two symbols, as resolved by the
 * TypeScript checker.
 *
 * When a call or reference cannot be resolved statically — dependency
 * injection, a callback passed through an unrelated interface, an event
 * emitter, dynamic property access — `resolved` is `false` and `reason`
 * explains why. Per the "honest about gaps" principle, these are never
 * silently dropped: they always show up in `Walkthrough.unresolvedEdges`.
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
      /** Best-effort description of what the call/reference looked like, e.g. `this.handler(...)`. */
      toHint: string;
      kind: EdgeKind;
      /** Why this could not be resolved, e.g. "target is a constructor-injected interface member". */
      reason: string;
    };
