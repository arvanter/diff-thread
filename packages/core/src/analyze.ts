import {
  SCHEMA_VERSION,
  type ResolvedRevisions,
  type VcsAdapter,
  type Walkthrough,
} from './types/index.js';
import {
  type ResolvedRepo,
  resolveRevisions,
  parseDiff,
  mapHunksToSymbols,
  buildChangeGraph,
  findEntryPoints,
  orderStories,
  bucketMechanical,
  loadProjects,
  type LoadedProjects,
} from './pipeline/index.js';
import { compareCodePoints } from './util/index.js';

export interface AnalyzeOptions {
  vcs: VcsAdapter;
  /** Any directory inside the repository. */
  repoRoot: string;
  baseRef: string;
  /** Defaults to the adapter's default (`HEAD` for git). Uncommitted changes are never included. */
  headRef?: string;
  /** Overrides the derived `RepoRef.id`. */
  repoId?: string;
  /** Repo-relative path of the tsconfig to analyse. Defaults to `tsconfig.json`. */
  project?: string;
  signal?: AbortSignal;
  /** Run-dependent messages (e.g. a dirty checkout) that must not go into the Walkthrough. */
  onDiagnostic?: (message: string) => void;
}

/** Rejected when `signal` aborts; a failure caused by the abort is kept as `cause`. */
export class AnalysisAbortedError extends Error {
  constructor(options?: { cause?: unknown }) {
    super('analysis aborted', options);
    this.name = 'AnalysisAbortedError';
  }
}

export const UNCOMMITTED_CHANGES_DIAGNOSTIC =
  'uncommitted changes are not included: DiffThread compares commits only (the merge-base of base and head, against head)';

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted === true) {
    throw new AnalysisAbortedError();
  }
}

function asAbortIfAborted(error: unknown, signal: AbortSignal | undefined): unknown {
  if (signal?.aborted === true && !(error instanceof AnalysisAbortedError)) {
    return new AnalysisAbortedError({ cause: error });
  }

  return error;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Produces the Walkthrough for the diff between the merge-base of `baseRef`
 * and the head. Temporary checkouts are always removed; a failure to remove
 * them is reported through `onDiagnostic`.
 */
export async function analyze(options: AnalyzeOptions): Promise<Walkthrough> {
  assertRefsNotEmpty(options);
  throwIfAborted(options.signal);

  const resolved = await resolve(options);

  try {
    return await runStages(resolved, options);
  } catch (error) {
    throw asAbortIfAborted(error, options.signal);
  } finally {
    await cleanUp(resolved.revisions, options.onDiagnostic);
  }
}

function assertRefsNotEmpty(options: AnalyzeOptions): void {
  if (options.baseRef.trim() === '') {
    throw new Error('base ref must not be empty');
  }

  if (options.headRef?.trim() === '') {
    throw new Error('head ref must not be empty');
  }
}

async function resolve(options: AnalyzeOptions): Promise<ResolvedRepo> {
  const { signal } = options;

  try {
    return await resolveRevisions({
      vcs: options.vcs,
      repoRoot: options.repoRoot,
      baseRef: options.baseRef,
      ...(options.headRef !== undefined ? { headRef: options.headRef } : {}),
      ...(options.repoId !== undefined ? { repoId: options.repoId } : {}),
      ...(signal !== undefined ? { signal } : {}),
    });
  } catch (error) {
    throw asAbortIfAborted(error, signal);
  }
}

async function runStages(resolved: ResolvedRepo, options: AnalyzeOptions): Promise<Walkthrough> {
  const { signal } = options;
  const { revisions } = resolved;
  const repoId = resolved.repo.id;

  if (revisions.hasUncommittedChanges) {
    options.onDiagnostic?.(UNCOMMITTED_CHANGES_DIAGNOSTIC);
  }

  throwIfAborted(signal);
  const rawDiff = await options.vcs.getUnifiedDiff(revisions, signal);

  throwIfAborted(signal);
  const files = parseDiff({ repoId, rawDiff });
  const projects = await load(revisions, options);

  throwIfAborted(signal);
  const { changes, formattingOnly, unattributedHunks, linkedResources, warnings } =
    await mapHunksToSymbols({
      projects,
      files,
      ...(signal !== undefined ? { signal } : {}),
    });

  throwIfAborted(signal);
  const buckets = bucketMechanical({
    repoId,
    files,
    projects,
    changes,
    formattingOnly,
    unattributedHunks,
  });

  throwIfAborted(signal);
  const graph = await buildChangeGraph({
    projects,
    files,
    changes: buckets.storyChanges,
    linkedResources,
    ...(signal !== undefined ? { signal } : {}),
  });

  throwIfAborted(signal);
  const entryPoints = findEntryPoints({ changes: buckets.storyChanges, graph });
  const stories = orderStories({ entryPoints, changes: buckets.storyChanges, graph });

  return {
    schemaVersion: SCHEMA_VERSION,
    repos: [resolved.repo],
    stories,
    mechanicalChanges: buckets.mechanicalChanges,
    testChanges: buckets.testChanges,
    context: graph.context,
    unresolvedEdges: graph.edges.filter((edge) => !edge.resolved),
    unclassifiedChanges: [],
    metadata: {
      baseRef: options.baseRef,
      headRef: revisions.headRef,
      baseCommit: revisions.baseCommit,
      headCommit: revisions.headCommit,
      project: projects.project,
      warnings: [...projects.warnings, ...warnings, ...buckets.warnings, ...graph.warnings].sort(
        compareCodePoints,
      ),
    },
  };
}

async function load(
  revisions: ResolvedRevisions,
  options: AnalyzeOptions,
): Promise<LoadedProjects> {
  const { signal, project } = options;

  throwIfAborted(signal);

  return loadProjects({
    revisions,
    ...(project !== undefined ? { project } : {}),
    ...(signal !== undefined ? { signal } : {}),
  });
}

async function cleanUp(
  revisions: ResolvedRevisions,
  onDiagnostic: AnalyzeOptions['onDiagnostic'],
): Promise<void> {
  try {
    await revisions.cleanup();
  } catch (error) {
    onDiagnostic?.(
      `could not remove temporary checkouts (the next run removes stale ones): ${errorMessage(error)}`,
    );
  }
}
