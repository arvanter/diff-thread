import type { SymbolChange, SymbolId, Story } from '../types/index.js';
import type { ChangeGraph } from './build-change-graph.js';

export interface OrderStoriesOptions {
  entryPoints: SymbolId[];
  changes: SymbolChange[];
  graph: ChangeGraph;
}

/**
 * Stage 5 of the analysis pipeline.
 *
 * For each entry point (in the order given), walks outgoing call edges
 * depth-first to produce an ordered `Story`. Two cases need explicit
 * handling, not just "don't crash":
 *
 * - **Cycles** — A calls B calls A. The walk must detect the repeat and
 *   stop recursing into it rather than looping forever; where the cycle
 *   is "broken" in the step order affects how reviewable the result is.
 * - **Shared symbols** — a symbol reachable from more than one entry
 *   point is rendered as a full `Step` in exactly one `Story` (the first
 *   that reaches it, in entry-point order) and as a `{ type: 'shared-ref' }`
 *   in every other `Story` that reaches it (see `Story` type docs).
 *
 * Not yet implemented — stubbed for M1 scaffolding.
 */
export function orderStories(_options: OrderStoriesOptions): Story[] {
  throw new Error('orderStories: not implemented');
}
