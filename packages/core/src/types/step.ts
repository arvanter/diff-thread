import type { Edge } from './edge.js';
import type { SymbolChange } from './diff.js';

/** One changed symbol in its story, with what calls it and what it calls. */
export interface Step {
  symbolChange: SymbolChange;
  /** Edges that target this symbol. */
  incoming: Edge[];
  /** Edges from this symbol. */
  outgoing: Edge[];
  /** Parameter type names. */
  inputTypes: string[];
  /** Return type names. */
  outputTypes: string[];
  /** True if an input or output type is itself changed in this Walkthrough. */
  hasChangedTypes: boolean;
}
