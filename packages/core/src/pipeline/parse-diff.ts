import type { FileDiff } from '../types/index.js';

export interface ParseDiffOptions {
  repoId: string;
  /** Text from `VcsAdapter.getUnifiedDiff`. */
  rawDiff: string;
}

export function parseDiff(_options: ParseDiffOptions): FileDiff[] {
  throw new Error('parseDiff: not implemented');
}
