import type { RepoRef } from './repo.js';
import type { SymbolId } from './symbol.js';
import type { SymbolChange } from './diff.js';
import type { Edge } from './edge.js';
import type { Story } from './story.js';

/** A changed file that was bucketed out of the story graph rather than walked. */
export interface MechanicalChange {
  repoId: string;
  filePath: string;
  /** Why this file was bucketed here instead of appearing in a story. */
  reason: 'lockfile' | 'generated' | 'rename-or-move' | 'formatting-only' | 'config';
}

/** A changed test file, attached to a symbol when resolvable, otherwise left in the bucket. */
export type TestChange =
  | { attached: true; repoId: string; filePath: string; exercisesSymbol: SymbolId }
  | { attached: false; repoId: string; filePath: string };

/** Diagnostic and provenance information about how a Walkthrough was produced. */
export interface AnalysisMetadata {
  baseRef: string;
  headRef: string;
  /** ISO 8601 timestamp when analysis started. */
  startedAt: string;
  /** Wall-clock milliseconds spent in each pipeline stage, keyed by stage name. */
  timings: Record<string, number>;
  /** Non-fatal issues surfaced during analysis, e.g. "skipped file: unparseable". */
  warnings: string[];
}

/**
 * The root output of the analysis pipeline — everything the CLI, the
 * future web UI, and the future MCP server render from.
 *
 * Treat the shape of this type (and everything it references) as a
 * versioned public contract: see `SCHEMA_VERSION` in `./schema-version.ts`.
 * Bump that constant on any breaking change.
 */
export interface Walkthrough {
  schemaVersion: string;
  repos: RepoRef[];
  stories: Story[];
  mechanicalChanges: MechanicalChange[];
  testChanges: TestChange[];
  /** Every unresolved Edge encountered anywhere during analysis, regardless of which story (if any) its `from` symbol belongs to. */
  unresolvedEdges: Edge[];
  /** Changed symbols that ended up in no story and no bucket — should be empty; non-empty indicates a pipeline gap. */
  unclassifiedChanges: SymbolChange[];
  metadata: AnalysisMetadata;
}
