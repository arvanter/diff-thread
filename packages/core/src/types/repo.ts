/**
 * Identifies a single repository under analysis.
 *
 * M1 only ever produces one `RepoRef`, but every `SymbolId` and file
 * reference in the data model carries a `repoId` regardless, so that a
 * future multi-repo merge (see docs/ROADMAP.md) can combine walkthroughs
 * from several repos without changing this type or anything that
 * references it.
 */
export interface RepoRef {
  /** Stable short identifier, unique within a Walkthrough. Conventionally the directory name. */
  id: string;
  /** Absolute path to the repository root on disk at analysis time. */
  root: string;
  /** Remote URL (e.g. git@github.com:org/repo.git), if known. Not required for local-only analysis. */
  remoteUrl?: string;
}
