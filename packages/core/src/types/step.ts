import type { Edge } from './edge.js';
import type { SymbolChange } from './diff.js';

/**
 * One symbol change presented in the context of its story: what calls it,
 * what it calls, and whether the shapes flowing through it changed.
 *
 * A Step's `symbolChange` may be shared across multiple Stories (see
 * `Story` docs) — callers should render it in full only once and reference
 * it elsewhere, which is why `Step` carries no story-specific ordering
 * information itself; ordering lives in `Story.steps`.
 */
export interface Step {
  symbolChange: SymbolChange;
  /** Edges where this symbol is the target — i.e. who calls/references it. */
  incoming: Edge[];
  /** Edges where this symbol is the source — i.e. what it calls/references. */
  outgoing: Edge[];
  /** Type names this symbol consumes as input (parameter types), for data-trace support (M3). */
  inputTypes: string[];
  /** Type names this symbol produces as output (return type), for data-trace support (M3). */
  outputTypes: string[];
  /** True if any type in `inputTypes`/`outputTypes` is itself a changed symbol in this Walkthrough. */
  hasChangedTypes: boolean;
}
