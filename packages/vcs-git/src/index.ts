/**
 * @diffthread/vcs-git
 *
 * The only package in DiffThread that knows about git specifically. It
 * resolves refs to on-disk paths and produces raw unified-diff text; it
 * has no knowledge of DiffThread's data model (`RepoRef`, `SymbolId`,
 * etc. all live in @diffthread/core). That's deliberate: a future
 * `@diffthread/vcs-<other>` package (Mercurial, Perforce, a plain
 * directory snapshot pair) would expose the same two functions with the
 * same shapes, and core's pipeline would not need to change to accept it
 * — see docs/ARCHITECTURE.md#vcs-boundary.
 */

export interface ResolveRevisionsOptions {
  /** Absolute path to the repository root. */
  repoRoot: string;
  /** Base ref to diff against, e.g. `main` or a commit SHA. */
  baseRef: string;
  /** Head ref, e.g. `HEAD`. Defaults to the working tree (uncommitted changes included) when omitted. */
  headRef?: string;
}

export interface ResolvedRevisions {
  /** Path to a temporary `git worktree` checked out at `baseRef`. */
  baseWorktreePath: string;
  /** Path to the head revision: `repoRoot` itself for working-tree HEAD, or another temporary worktree for a fixed ref. */
  headPath: string;
  /** Removes any temporary worktrees created for this resolution. Always call this when done. */
  cleanup: () => Promise<void>;
}

/**
 * Checks out `baseRef` into a temporary `git worktree` so the base and
 * head revisions exist as two separate directories on disk, each loadable
 * as its own ts-morph `Project`.
 *
 * Not yet implemented — stubbed for M1 scaffolding.
 */
export async function resolveRevisions(
  _options: ResolveRevisionsOptions,
): Promise<ResolvedRevisions> {
  throw new Error('resolveRevisions: not implemented');
}

export interface GetUnifiedDiffOptions {
  repoRoot: string;
  baseRef: string;
  headRef?: string;
}

/**
 * Runs `git diff` between `baseRef` and `headRef` and returns the raw
 * unified-diff text for the whole repository. This is the full extent of
 * this package's involvement in diffing — turning that text into
 * structured `DiffHunk`s is VCS-agnostic and lives in
 * `@diffthread/core`'s `parse-diff` pipeline stage, via the `diff`
 * package.
 *
 * Not yet implemented — stubbed for M1 scaffolding.
 */
export async function getUnifiedDiff(_options: GetUnifiedDiffOptions): Promise<string> {
  throw new Error('getUnifiedDiff: not implemented');
}
