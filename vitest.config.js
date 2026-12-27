import { configDefaults, defineConfig } from 'vitest/config';
import { BalancedShards } from './vitest.shards.js';

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, '.ai/**', 'fixtures/**'],
    environmentMatchGlobs: [['**/*.test.tsx', 'jsdom']],
    sequence: { sequencer: BalancedShards },
  },
});
