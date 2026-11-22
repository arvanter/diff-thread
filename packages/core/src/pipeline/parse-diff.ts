import type { DiffHunk } from '../types/index.js';

export interface ParseDiffOptions {
  repoId: string;
  /** Raw unified-diff text for the whole repository, as produced by `@diffthread/vcs-git`'s `getUnifiedDiff`. */
  rawDiff: string;
}

/**
 * Stage 1b of the analysis pipeline.
 *
 * Parses unified-diff text into structured `DiffHunk[]` using the `diff`
 * package (`parsePatch`). This stage is deliberately VCS-agnostic — it
 * knows nothing about git — so that a future non-git `vcs-*` adapter only
 * needs to produce the same unified-diff text shape to plug into the rest
 * of the pipeline unchanged. See docs/ARCHITECTURE.md#vcs-boundary.
 *
 * Not yet implemented — stubbed for M1 scaffolding.
 */
export function parseDiff(_options: ParseDiffOptions): DiffHunk[] {
  throw new Error('parseDiff: not implemented');
}
