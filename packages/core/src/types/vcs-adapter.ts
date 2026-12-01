/**
 * What `analyze()` needs from a version-control system. Runtime only: never
 * serialized into a Walkthrough.
 */
export interface VcsAdapter {
  /**
   * Checks out the merge-base of `baseRef` and the head, and the head
   * commit, into temporary directories. Committed content only. On
   * rejection or abort, everything created has already been removed.
   */
  resolveRevisions: (options: VcsResolveRevisionsOptions) => Promise<ResolvedRevisions>;
  /**
   * The diff from `baseCommit` to `headCommit` as git-style extended unified
   * diff text, complete and UTF-8:
   *
   * - one `diff --git a/<old> b/<new>` section per file, with `a/`/`b/`
   *   prefixes and no colour;
   * - renames detected, copies not;
   * - binaries only as `Binary files … differ`;
   * - paths raw UTF-8, C-quoted only when they contain `"`, `\` or control
   *   characters;
   * - 3 context lines, `\n` line ends (a committed `\r` stays as content).
   *
   * `revisions` must come from this adapter's `resolveRevisions`.
   */
  getUnifiedDiff: (revisions: ResolvedRevisions, signal?: AbortSignal) => Promise<string>;
}

export interface VcsResolveRevisionsOptions {
  /** Any directory inside the repository. */
  repoRoot: string;
  baseRef: string;
  /** Defaults to the adapter's "currently checked-out commit" (`HEAD` for git). */
  headRef?: string;
  signal?: AbortSignal;
}

export interface ResolvedRevisions {
  /** Absolute path to the repository's top level. */
  repoRoot: string;
  /** The head ref used: as given, or the adapter's default. */
  headRef: string;
  /** The merge-base: what is actually compared. */
  baseCommit: string;
  headCommit: string;
  /** Absolute path to a temporary checkout of `baseCommit`. */
  basePath: string;
  /** Absolute path to a temporary checkout of `headCommit`. */
  headPath: string;
  /** `url` as configured, without credentials, query or fragment; `id` as lowercase `host/owner/repo`. */
  remote?: { url: string; id: string };
  /** The user's checkout has changes to tracked files that are not included. Untracked files are ignored. */
  hasUncommittedChanges: boolean;
  /** Removes the temporary checkouts. Idempotent and concurrency-safe; may reject. */
  cleanup: () => Promise<void>;
}
