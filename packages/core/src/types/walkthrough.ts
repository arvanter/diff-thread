import type { RepoRef } from './repo.js';
import type { SymbolId } from './symbol.js';
import type { SymbolChange } from './diff.js';
import type { Edge } from './edge.js';
import type { Story } from './story.js';

export interface MechanicalChange {
  repoId: string;
  filePath: string;
  reason: 'lockfile' | 'generated' | 'rename-or-move' | 'formatting-only' | 'config';
}

export type TestChange =
  | { attached: true; repoId: string; filePath: string; exercisesSymbol: SymbolId }
  | { attached: false; repoId: string; filePath: string };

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
  /** Every unresolved edge, whether or not its symbol is in a story. */
  unresolvedEdges: Edge[];
  /** Changes that fit no story or bucket. Non-empty means a pipeline gap. */
  unclassifiedChanges: SymbolChange[];
  metadata: AnalysisMetadata;
}
