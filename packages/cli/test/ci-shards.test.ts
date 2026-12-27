import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BalancedShards, SLOW_FILES } from '../../../vitest.shards.js';
import { ciTestJob } from './helpers/ci-test-job.js';

interface TestFile {
  moduleId: string;
}

interface ShardOptions {
  config: { root: string; shard: { index: number; count: number } };
}

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const Sharding = BalancedShards as unknown as new (vitest: ShardOptions) => {
  shard: (files: TestFile[]) => Promise<TestFile[]>;
};

const testFiles = readdirSync(join(ROOT, 'packages'))
  .map((name) => join(ROOT, 'packages', name, 'test'))
  .filter((folder) => existsSync(folder))
  .flatMap((folder) =>
    readdirSync(folder, { recursive: true, encoding: 'utf8' }).map((path) => join(folder, path)),
  )
  .filter((path) => /\.test\.tsx?$/u.test(path));

const testJob = ciTestJob();
const ciShards = [...testJob.matchAll(/^ {10}- \{ os: (\S+), shard: (\d+)\/(\d+) \}$/gmu)].map(
  ([, os = '', index, count]) => ({ os, index: Number(index), count: Number(count) }),
);

async function shardsOf(paths: readonly string[], count: number): Promise<string[][]> {
  return Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const sharding = new Sharding({ config: { root: ROOT, shard: { index: i + 1, count } } });
      const files = await sharding.shard(paths.map((moduleId) => ({ moduleId })));

      return files.map((file) => file.moduleId);
    }),
  );
}

describe('the shards of the tests', () => {
  it.each([1, 2, 3, 4, 5])('hold every test file exactly once when there are %i', async (count) => {
    const shards = await shardsOf(testFiles, count);

    expect(testFiles.length).toBeGreaterThan(100);
    expect(shards.flat().sort()).toEqual([...testFiles].sort());
  });

  it.each([2, 4])(
    'hold every test file of the page and the command line exactly once when there are %i',
    async (count) => {
      const chosen = testFiles.filter((path) => /[\\/]packages[\\/](?:cli|web)[\\/]/u.test(path));
      const shards = await shardsOf(chosen, count);

      expect(chosen.length).toBeGreaterThan(50);
      expect(shards.flat().sort()).toEqual([...chosen].sort());
    },
  );

  it('are the same whatever order the files are found in', async () => {
    expect(await shardsOf([...testFiles].reverse(), 4)).toEqual(await shardsOf(testFiles, 4));
  });

  it('share the slow files out', async () => {
    const [slowest, second, ...others] = Object.entries(SLOW_FILES)
      .sort(([, left], [, right]) => right - left)
      .map(([path]) => join(ROOT, path));
    const shards = await shardsOf([slowest ?? '', second ?? '', ...others], 2);

    expect(shards.map((files) => files[0])).toEqual([slowest, second]);
  });

  it.each([2, 4])(
    'have about as many seconds of slow files each when there are %i',
    async (count) => {
      const seconds = new Map(
        Object.entries(SLOW_FILES).map(([path, time]) => [join(ROOT, path), time]),
      );
      const totals = (await shardsOf([...seconds.keys()], count)).map((paths) =>
        paths.reduce((sum, path) => sum + (seconds.get(path) ?? 0), 0),
      );
      const even = totals.reduce((sum, total) => sum + total, 0) / count;

      expect(Math.max(...totals)).toBeLessThan(even * 1.1);
    },
  );

  it('know only slow files that are there', () => {
    expect(Object.keys(SLOW_FILES).filter((path) => !existsSync(join(ROOT, path)))).toEqual([]);
  });

  it.each(['ubuntu-latest', 'windows-latest'])('all run in CI, each once, on %s', (os) => {
    const shards = ciShards.filter((shard) => shard.os === os);

    expect(shards.length).toBeGreaterThan(0);
    expect(shards.map(({ index, count }) => `${String(index)}/${String(count)}`)).toEqual(
      shards.map((_, i) => `${String(i + 1)}/${String(shards.length)}`),
    );
  });

  it('are each run by a job of their own', () => {
    expect(testJob).toMatch(/^ {6}- run: pnpm run test --shard=\$\{\{ matrix\.shard \}\}$/mu);
    expect(testJob).not.toMatch(/^ *(- )?(if|continue-on-error):/mu);
  });
});
