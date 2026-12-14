import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getUnifiedDiff, resolveRevisions } from '@diffthread/vcs-git';
import {
  bucketMechanical,
  buildChangeGraph,
  type BucketMechanicalResult,
  loadProjects,
  mapHunksToSymbols,
  parseDiff,
  type ChangeGraph,
  type LoadedProjects,
  type MapHunksToSymbolsResult,
} from '../../src/pipeline/index.js';
import type { FileDiff } from '../../src/types/index.js';
import { buildFixtureRepo, type FixtureRepoOptions } from './build-fixture-repo.js';

export const fixturesRoot = fileURLToPath(new URL('../../../../fixtures', import.meta.url));

export interface MappedFixture {
  files: FileDiff[];
  result: MapHunksToSymbolsResult;
}

export interface GraphedFixture extends MappedFixture {
  buckets: BucketMechanicalResult;
  graph: ChangeGraph;
}

export interface MapFixtureOptions {
  repo?: FixtureRepoOptions;
  project?: string;
  /** Runs while the checkouts still exist, e.g. to ask the type checker about them. */
  inspect?: (projects: LoadedProjects) => void;
}

type Stages<T> = (projects: LoadedProjects, files: FileDiff[]) => Promise<T>;

async function runFixture<T>(
  name: string,
  options: MapFixtureOptions,
  stages: Stages<T>,
): Promise<T> {
  const repo = await buildFixtureRepo(resolve(fixturesRoot, name), options.repo);

  try {
    const revisions = await resolveRevisions({
      repoRoot: repo.repoRoot,
      baseRef: repo.baseRef,
      headRef: repo.headRef,
    });

    try {
      const files = parseDiff({ repoId: 'fixture', rawDiff: await getUnifiedDiff(revisions) });
      const projects = await loadProjects({
        revisions,
        ...(options.project !== undefined ? { project: options.project } : {}),
      });

      options.inspect?.(projects);

      return await stages(projects, files);
    } finally {
      await revisions.cleanup();
    }
  } finally {
    await repo.cleanup();
  }
}

/** Runs a fixture (a name under `fixtures/`, or an absolute path) through the real pipeline up to `mapHunksToSymbols`. */
export function mapFixture(name: string, options: MapFixtureOptions = {}): Promise<MappedFixture> {
  return runFixture(name, options, async (projects, files) => ({
    files,
    result: await mapHunksToSymbols({ projects, files }),
  }));
}

/** Runs a fixture through the real pipeline up to `buildChangeGraph`, which gets the bucket's `storyChanges`. */
export function graphFixture(
  name: string,
  options: MapFixtureOptions = {},
): Promise<GraphedFixture> {
  return runFixture(name, options, async (projects, files) => {
    const result = await mapHunksToSymbols({ projects, files });
    const buckets = bucketMechanical({
      repoId: 'fixture',
      files,
      projects,
      changes: result.changes,
      formattingOnly: result.formattingOnly,
      unattributedHunks: result.unattributedHunks,
    });
    const graph = await buildChangeGraph({
      projects,
      files,
      changes: buckets.storyChanges,
      linkedResources: result.linkedResources,
    });

    return { files, result, buckets, graph };
  });
}
