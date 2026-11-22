import type { SymbolChange, SymbolId } from '../types/index.js';
import type { ChangeGraph } from './build-change-graph.js';

export interface FindEntryPointsOptions {
  changes: SymbolChange[];
  graph: ChangeGraph;
}

/**
 * Stage 4 of the analysis pipeline.
 *
 * An entry point is a changed symbol that no other *changed* symbol
 * calls — i.e. nothing in `graph.edges` has it as a `to` where the `from`
 * is also in `changes`. It may still be called by unchanged context
 * symbols; that doesn't disqualify it.
 *
 * The order of the returned list matters: it becomes the default story
 * order in the Walkthrough, so ties should be broken deterministically
 * (e.g. by file path then declaration order) rather than by iteration
 * order of an intermediate Map/Set — see docs/ROADMAP.md's open question
 * on story ordering.
 *
 * Not yet implemented — stubbed for M1 scaffolding.
 */
export function findEntryPoints(_options: FindEntryPointsOptions): SymbolId[] {
  throw new Error('findEntryPoints: not implemented');
}
