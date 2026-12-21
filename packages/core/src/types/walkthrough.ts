import type { RepoRef } from './repo.js';
import type { SymbolChange } from './diff.js';
import type { ContextGraph } from './context-graph.js';
import type { Edge } from './edge.js';
import type { EdgeUses } from './edge-uses.js';
import type { MechanicalChange } from './mechanical-change.js';
import type { Story } from './story.js';
import type { TestChange } from './test-change.js';

export interface AnalysisMetadata {
  /** As given. */
  baseRef: string;
  /** As given, or the adapter's default (`HEAD` for git). */
  headRef: string;
  /** The merge-base of `baseRef` and `headRef`: what was actually compared. */
  baseCommit: string;
  headCommit: string;
  /** The tsconfig analysed, repo-relative with forward slashes. */
  project: string;
  /**
   * Gaps that limited the analysis without stopping it, such as package
   * imports that did not resolve, each labelled with the sides it occurs
   * on. Sorted by code point.
   */
  warnings: string[];
}

/** The analysis result. Same commits in, byte-identical JSON out. */
export interface Walkthrough {
  /** See `SCHEMA_VERSION`. */
  schemaVersion: string;
  repos: RepoRef[];
  stories: Story[];
  mechanicalChanges: MechanicalChange[];
  testChanges: TestChange[];
  /** The unchanged code around the change, referenced elsewhere by `SymbolId`. */
  context: ContextGraph;
  /**
   * Every unresolved edge that starts in a changed symbol, whether or not
   * that symbol is in a story. Gaps inside unchanged context code are not
   * listed.
   */
  unresolvedEdges: Edge[];
  /**
   * Where each edge listed in the Walkthrough is made in TypeScript code:
   * one entry per edge with at least one use there, links and gaps alike,
   * sorted as `context.edges` is (`from`, then resolved before unresolved,
   * then `to` or `toHint`, then kind, then reason). An edge made only by a
   * template binding, and a class's link to its template or styles, has no
   * entry; an edge also made by an inline template lists only its
   * TypeScript uses.
   */
  edgeUses: EdgeUses[];
  /** Changes that fit no story or bucket. Non-empty means a pipeline gap. */
  unclassifiedChanges: SymbolChange[];
  metadata: AnalysisMetadata;
}
