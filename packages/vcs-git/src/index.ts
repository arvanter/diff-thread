/**
 * The git implementation of `@diffthread/core`'s `VcsAdapter`, which
 * documents the contract. These types must stay identical to core's.
 */

export interface ResolveRevisionsOptions {
  repoRoot: string;
  baseRef: string;
  /** Defaults to `HEAD`. */
  headRef?: string;
  signal?: AbortSignal;
}

export interface ResolvedRevisions {
  repoRoot: string;
  headRef: string;
  baseCommit: string;
  headCommit: string;
  basePath: string;
  headPath: string;
  remote?: { url: string; id: string };
  hasUncommittedChanges: boolean;
  cleanup: () => Promise<void>;
}

export function resolveRevisions(_options: ResolveRevisionsOptions): Promise<ResolvedRevisions> {
  return Promise.reject(new Error('resolveRevisions: not implemented'));
}

export function getUnifiedDiff(
  _revisions: ResolvedRevisions,
  _signal?: AbortSignal,
): Promise<string> {
  return Promise.reject(new Error('getUnifiedDiff: not implemented'));
}
