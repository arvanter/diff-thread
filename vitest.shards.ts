import { relative } from 'node:path';
import { BaseSequencer } from 'vitest/node';

/** Seconds on the Windows runner, for `--shard` to share the slow files out evenly. */
export const SLOW_FILES: Readonly<Record<string, number>> = {
  'packages/cli/test/fixture-walkthroughs.test.ts': 150,
  'packages/core/test/bucket-mechanical-fixtures.test.ts': 25,
  'packages/core/test/bucket-mechanical.test.ts': 30,
  'packages/core/test/build-change-graph-context.test.ts': 40,
  'packages/core/test/build-change-graph-templates.test.ts': 25,
  'packages/core/test/build-change-graph-uses.test.ts': 15,
  'packages/core/test/build-change-graph.test.ts': 70,
  'packages/core/test/load-projects.test.ts': 60,
  'packages/core/test/map-hunks-to-symbols-fixtures.test.ts': 115,
  'packages/core/test/order-stories-fixtures.test.ts': 10,
  'packages/core/test/parse-diff-fixtures.test.ts': 10,
  'packages/core/test/symbol-ranges.test.ts': 15,
  'packages/vcs-git/test/resolve-revisions.test.ts': 30,
};
const OTHER_FILE = 2;

type Files = Awaited<ReturnType<BaseSequencer['shard']>>;

interface PlacedFile {
  file: Files[number];
  path: string;
}

interface Shard {
  seconds: number;
  files: Files;
}

function secondsOf(path: string): number {
  return SLOW_FILES[path] ?? OTHER_FILE;
}

function slowestFirst(left: PlacedFile, right: PlacedFile): number {
  return secondsOf(right.path) - secondsOf(left.path) || (left.path < right.path ? -1 : 1);
}

function lightest(shards: readonly Shard[]): Shard {
  return shards.reduce((least, next) => (next.seconds < least.seconds ? next : least));
}

export class BalancedShards extends BaseSequencer {
  override shard(files: Files): Promise<Files> {
    const { root, shard } = this.ctx.config;

    if (shard === undefined) {
      return Promise.resolve(files);
    }

    const shards = Array.from({ length: shard.count }, (): Shard => ({ seconds: 0, files: [] }));
    const placed = files
      .map((file) => ({ file, path: relative(root, file.moduleId).replaceAll('\\', '/') }))
      .sort(slowestFirst);

    for (const { file, path } of placed) {
      const target = lightest(shards);

      target.seconds += secondsOf(path);
      target.files.push(file);
    }

    return Promise.resolve(shards[shard.index - 1]?.files ?? []);
  }
}
