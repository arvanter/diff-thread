import type { Edge, SymbolChange } from '../types/index.js';
import type { ResolvedRepo } from './resolve-revisions.js';

export interface BuildChangeGraphOptions {
  revisions: ResolvedRepo;
  changes: SymbolChange[];
}

export interface ChangeGraph {
  /** All edges among changed symbols, plus one hop out to unchanged callers/callees. */
  edges: Edge[];
  /** Symbols reached one hop outside the changed set — present for context, not diffed. */
  contextSymbols: SymbolChange[];
}

/**
 * Stage 3 of the analysis pipeline.
 *
 * Uses the TypeScript checker (via ts-morph) to resolve call and reference
 * edges between changed symbols. Also walks one hop out to unchanged
 * callers and callees so a story can show "this changed function is called
 * from X" even when X itself didn't change.
 *
 * Per the "honest about gaps" principle: any call or reference that cannot
 * be resolved to a single declaration — dependency injection, a callback
 * invoked through a stored reference, an event emitter, dynamic property
 * access — becomes an `Edge` with `resolved: false` and a `reason`. These
 * are never dropped; they are collected into `Walkthrough.unresolvedEdges`
 * by the caller.
 *
 * Not yet implemented — stubbed for M1 scaffolding.
 */
export async function buildChangeGraph(_options: BuildChangeGraphOptions): Promise<ChangeGraph> {
  throw new Error('buildChangeGraph: not implemented');
}
