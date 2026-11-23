import { basename } from 'node:path';
import type { RepoRef, ResolvedRevisions, VcsAdapter } from '../types/index.js';

export interface ResolveRevisionsOptions {
  vcs: VcsAdapter;
  repoRoot: string;
  baseRef: string;
  headRef?: string;
  repoId?: string;
  signal?: AbortSignal;
}

export interface ResolvedRepo {
  repo: RepoRef;
  revisions: ResolvedRevisions;
}

/** Cleans up the adapter's checkouts itself if it fails after they exist. */
export async function resolveRevisions(options: ResolveRevisionsOptions): Promise<ResolvedRepo> {
  const revisions = await options.vcs.resolveRevisions({
    repoRoot: options.repoRoot,
    baseRef: options.baseRef,
    ...(options.headRef !== undefined ? { headRef: options.headRef } : {}),
    ...(options.signal !== undefined ? { signal: options.signal } : {}),
  });

  try {
    const remote = revisions.remote;
    const id = [options.repoId, remote?.id, basename(revisions.repoRoot)].find(
      (candidate): candidate is string => candidate !== undefined && candidate.trim() !== '',
    );

    if (id === undefined) {
      throw new Error(
        `could not derive a repo id for ${revisions.repoRoot}: no remote and no directory name; pass a repo id explicitly`,
      );
    }

    return {
      repo: {
        id,
        ...(remote !== undefined ? { remoteUrl: remote.url } : {}),
      },
      revisions,
    };
  } catch (error) {
    await revisions.cleanup().catch(() => undefined);

    throw error;
  }
}
