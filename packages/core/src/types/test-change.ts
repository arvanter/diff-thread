import type { SymbolId } from './symbol.js';

/**
 * A changed test file. One `attached: true` entry per story change the test
 * imports directly (the imported symbol or a member nested under it), or
 * one `attached: false` entry when it imports none. `exercisesSymbol` is
 * always the symbol of a full step in a story. `filePath` is head-side
 * (base-side for a deleted file), repo-relative with forward slashes.
 */
export type TestChange =
  | { attached: true; repoId: string; filePath: string; exercisesSymbol: SymbolId }
  | { attached: false; repoId: string; filePath: string };
