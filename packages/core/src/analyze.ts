import { SCHEMA_VERSION, type Walkthrough } from './types/index.js';
import {
  resolveRevisions,
  parseDiff,
  mapHunksToSymbols,
  buildChangeGraph,
  findEntryPoints,
  orderStories,
  bucketMechanical,
} from './pipeline/index.js';

export interface AnalyzeOptions {
  repoId: string;
  repoRoot: string;
  baseRef: string;
  /** Defaults to the working tree when omitted. */
  headRef?: string;
}

/**
 * Runs the full six-stage analysis pipeline (see docs/ARCHITECTURE.md) and
 * assembles the result into a `Walkthrough`. This is the single entry
 * point `@diffthread/cli`'s `analyze` command calls — the CLI itself does
 * not call individual pipeline stages.
 *
 * Not yet implemented — stubbed for M1 scaffolding. Each stage it calls is
 * itself a stub, so this throws as soon as the first one runs.
 */
export async function analyze(options: AnalyzeOptions): Promise<Walkthrough> {
  const resolved = await resolveRevisions({
    repoId: options.repoId,
    repoRoot: options.repoRoot,
    baseRef: options.baseRef,
    ...(options.headRef !== undefined ? { headRef: options.headRef } : {}),
  });

  try {
    const hunks = parseDiff({ repoId: options.repoId, rawDiff: '' });
    const { changes, unattributedHunks } = await mapHunksToSymbols({ revisions: resolved, hunks });
    const graph = await buildChangeGraph({ revisions: resolved, changes });
    const entryPoints = findEntryPoints({ changes, graph });
    const stories = orderStories({ entryPoints, changes, graph });
    const { mechanicalChanges, testChanges } = bucketMechanical({
      repoId: options.repoId,
      unattributedHunks,
      changes,
    });

    return {
      schemaVersion: SCHEMA_VERSION,
      repos: [resolved.repo],
      stories,
      mechanicalChanges,
      testChanges,
      unresolvedEdges: graph.edges.filter((edge) => !edge.resolved),
      unclassifiedChanges: [],
      metadata: {
        baseRef: options.baseRef,
        headRef: options.headRef ?? 'HEAD',
        startedAt: new Date().toISOString(),
        timings: {},
        warnings: [],
      },
    };
  } finally {
    await resolved.cleanup();
  }
}
