import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getUnifiedDiff, resolveRevisions } from '@diffthread/vcs-git';
import {
  loadProjects,
  mapHunksToSymbols,
  parseDiff,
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

export interface MapFixtureOptions {
  repo?: FixtureRepoOptions;
  project?: string;
  /** Runs while the checkouts still exist, e.g. to ask the type checker about them. */
  inspect?: (projects: LoadedProjects) => void;
}

/** Runs a fixture (a name under `fixtures/`, or an absolute path) through the real pipeline up to `mapHunksToSymbols`. */
export async function mapFixture(
  name: string,
  options: MapFixtureOptions = {},
): Promise<MappedFixture> {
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

      return { files, result: await mapHunksToSymbols({ projects, files }) };
    } finally {
      await revisions.cleanup();
    }
  } finally {
    await repo.cleanup();
  }
}
