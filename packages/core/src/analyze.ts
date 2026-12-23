import {
  SCHEMA_VERSION,
  type Fact,
  type ResolvedRevisions,
  type Story,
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
  findFacts,
  bucketMechanical,
  loadProjects,
  type LoadedProjects,
  type BucketMechanicalResult,
  type ChangeGraph,
} from './pipeline/index.js';
import { compareCodePoints } from './util/index.js';

export const AnalysisStage = {
  resolveRevisions: 'resolve-revisions',
  getUnifiedDiff: 'get-unified-diff',
  parseDiff: 'parse-diff',
  loadProjects: 'load-projects',
  mapHunksToSymbols: 'map-hunks-to-symbols',
  bucketMechanical: 'bucket-mechanical',
  buildChangeGraph: 'build-change-graph',
  findEntryPoints: 'find-entry-points',
  orderStories: 'order-stories',
  findFacts: 'find-facts',
  cleanup: 'cleanup',
} as const;

export type AnalysisStage = (typeof AnalysisStage)[keyof typeof AnalysisStage];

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
  /**
   * Called synchronously as each stage starts, in `AnalysisStage` order,
   * and never for a stage an abort stops before it starts. `cleanup` is
   * reported whenever revisions were resolved, also after a failure; if
   * the callback throws there, the checkouts are still removed, the run's
   * outcome is kept and the error goes to `onDiagnostic`. A throw on any
   * other stage fails the run, after the checkouts are removed. For
   * progress or timing outside the Walkthrough: it carries no timing data
   * itself.
   */
  onStage?: (stage: AnalysisStage) => void;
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

function enter(stage: AnalysisStage, options: AnalyzeOptions): void {
  throwIfAborted(options.signal);
  options.onStage?.(stage);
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
    await cleanUp(resolved.revisions, options);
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

  options.onStage?.(AnalysisStage.resolveRevisions);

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

interface StageResults {
  projects: LoadedProjects;
  warnings: string[];
  buckets: BucketMechanicalResult;
  graph: ChangeGraph;
  stories: Story[];
  facts: Fact[];
}

async function runStages(resolved: ResolvedRepo, options: AnalyzeOptions): Promise<Walkthrough> {
  const { signal } = options;
  const { revisions } = resolved;
  const repoId = resolved.repo.id;

  if (revisions.hasUncommittedChanges) {
    options.onDiagnostic?.(UNCOMMITTED_CHANGES_DIAGNOSTIC);
  }

  enter(AnalysisStage.getUnifiedDiff, options);
  const rawDiff = await options.vcs.getUnifiedDiff(revisions, signal);

  enter(AnalysisStage.parseDiff, options);
  const files = parseDiff({ repoId, rawDiff });
  const projects = await load(revisions, options);

  enter(AnalysisStage.mapHunksToSymbols, options);
  const { changes, formattingOnly, unattributedHunks, linkedResources, warnings } =
    await mapHunksToSymbols({
      projects,
      files,
      ...(signal !== undefined ? { signal } : {}),
    });

  enter(AnalysisStage.bucketMechanical, options);
  const buckets = bucketMechanical({
    repoId,
    files,
    projects,
    changes,
    formattingOnly,
    unattributedHunks,
  });

  enter(AnalysisStage.buildChangeGraph, options);
  const graph = await buildChangeGraph({
    projects,
    files,
    changes: buckets.storyChanges,
    linkedResources,
    ...(signal !== undefined ? { signal } : {}),
  });

  enter(AnalysisStage.findEntryPoints, options);
  const entryPoints = findEntryPoints({ changes: buckets.storyChanges, graph });

  enter(AnalysisStage.orderStories, options);
  const stories = orderStories({ entryPoints, changes: buckets.storyChanges, graph });

  enter(AnalysisStage.findFacts, options);
  const facts = findFacts({
    changes: buckets.storyChanges,
    graph,
    stories,
    mechanicalChanges: buckets.mechanicalChanges,
  });

  return assemble(resolved, options, { projects, warnings, buckets, graph, stories, facts });
}

function assemble(
  resolved: ResolvedRepo,
  options: AnalyzeOptions,
  { projects, warnings, buckets, graph, stories, facts }: StageResults,
): Walkthrough {
  const { revisions } = resolved;

  return {
    schemaVersion: SCHEMA_VERSION,
    repos: [resolved.repo],
    stories,
    mechanicalChanges: buckets.mechanicalChanges,
    testChanges: buckets.testChanges,
    context: graph.context,
    unresolvedEdges: graph.edges.filter((edge) => !edge.resolved),
    edgeUses: graph.edgeUses,
    facts,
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

  enter(AnalysisStage.loadProjects, options);

  return loadProjects({
    revisions,
    ...(project !== undefined ? { project } : {}),
    ...(signal !== undefined ? { signal } : {}),
  });
}

async function cleanUp(revisions: ResolvedRevisions, options: AnalyzeOptions): Promise<void> {
  try {
    reportCleanup(options);
  } finally {
    await removeCheckouts(revisions, options);
  }
}

function reportCleanup(options: AnalyzeOptions): void {
  try {
    options.onStage?.(AnalysisStage.cleanup);
  } catch (error) {
    options.onDiagnostic?.(`the onStage callback failed on cleanup: ${errorMessage(error)}`);
  }
}

async function removeCheckouts(
  revisions: ResolvedRevisions,
  options: AnalyzeOptions,
): Promise<void> {
  const { onDiagnostic } = options;

  try {
    await revisions.cleanup();
  } catch (error) {
    onDiagnostic?.(
      `could not remove temporary checkouts (the next run removes stale ones): ${errorMessage(error)}`,
    );
  }
}
