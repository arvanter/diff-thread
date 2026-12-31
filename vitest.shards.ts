import { relative } from 'node:path';
import { BaseSequencer } from 'vitest/node';

/** Seconds on the Windows runner, for `--shard` to share the slow files out evenly. */
export const SLOW_FILES: Readonly<Record<string, number>> = {
  'packages/cli/test/fixture-walkthroughs.test.ts': 190,
  'packages/cli/test/one-word.test.ts': 10,
  'packages/cli/test/open-in-editor.test.ts': 10,
  'packages/core/test/bucket-mechanical-fixtures.test.ts': 35,
  'packages/core/test/bucket-mechanical.test.ts': 40,
  'packages/core/test/build-change-graph-context.test.ts': 55,
  'packages/core/test/build-change-graph-react-state.test.ts': 10,
  'packages/core/test/build-change-graph-template-uses.test.ts': 10,
  'packages/core/test/build-change-graph-templates.test.ts': 35,
  'packages/core/test/build-change-graph-uses.test.ts': 15,
  'packages/core/test/build-change-graph.test.ts': 85,
  'packages/core/test/choose-project.test.ts': 5,
  'packages/core/test/load-projects.test.ts': 105,
  'packages/core/test/map-hunks-to-symbols-fixtures.test.ts': 135,
  'packages/core/test/order-stories-fixtures.test.ts': 15,
  'packages/core/test/parse-diff-fixtures.test.ts': 15,
  'packages/core/test/symbol-ranges.test.ts': 15,
  'packages/vcs-git/test/find-revisions.test.ts': 65,
  'packages/vcs-git/test/network-git.test.ts': 10,
  'packages/vcs-git/test/pull-request.test.ts': 70,
  'packages/vcs-git/test/resolve-revisions.test.ts': 65,
  'packages/web/test/app/app.test.tsx': 15,
  'packages/web/test/app/reviewed-marks.test.tsx': 10,
  'packages/web/test/code/code-panel.test.tsx': 40,
  'packages/web/test/code/code-place.test.tsx': 15,
  'packages/web/test/code/code-view.test.tsx': 15,
  'packages/web/test/code/open-in-editor.test.tsx': 10,
  'packages/web/test/map/map-by-folder.test.tsx': 15,
  'packages/web/test/map/path-following.test.tsx': 20,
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
