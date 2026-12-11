import type { SymbolId } from './symbol.js';
import type { UnresolvedReason } from './unresolved-reason.js';

export const EdgeKind = {
  call: 'call',
  reference: 'reference',
  typeUsage: 'type-usage',
} as const;

export type EdgeKind = (typeof EdgeKind)[keyof typeof EdgeKind];

/**
 * A directed relationship between two symbols. A call, reference or type
 * usage that can't be resolved statically has `resolved: false` and a `reason`, and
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
      /**
       * The source text of the call, reference or type that could not be
       * resolved, with call arguments collapsed and whitespace normalised,
       * e.g. `this.logger.log(...)`.
       */
      toHint: string;
      kind: EdgeKind;
      reason: UnresolvedReason;
    };
