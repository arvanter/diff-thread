import process from 'node:process';
import { configDefaults, defineConfig } from 'vitest/config';
import { testSettings } from './vitest.affected.js';
import { BalancedShards } from './vitest.shards.js';

export default defineConfig({
  test: {
    ...testSettings(import.meta.dirname, process.env),
    exclude: [...configDefaults.exclude, '.ai/**', 'fixtures/**'],
    environmentMatchGlobs: [['**/*.test.tsx', 'jsdom']],
    sequence: { sequencer: BalancedShards },
  },
});
