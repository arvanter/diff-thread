import type { SymbolId, SymbolKind } from './symbol.js';

/**
 * A single unified-diff hunk, scoped to one file. This is the raw unit
 * `map-hunks-to-symbols` consumes before attributing lines to declarations.
 */
export interface DiffHunk {
  repoId: string;
  filePath: string;
  /** 1-based starting line in the base revision. */
  oldStart: number;
  oldLines: number;
  /** 1-based starting line in the head revision. */
  newStart: number;
  newLines: number;
  /** The `@@ ... @@` header line, kept for display and debugging. */
  header: string;
  /** Raw hunk body lines, each prefixed with ' ', '+', or '-' as in unified diff format. */
  lines: string[];
}

/** How a symbol's body changed between base and head. */
export type ChangeKind = 'added' | 'removed' | 'modified' | 'signature-changed';

/**
 * One changed declaration, with enough context to render a diff and to
 * reason about whether its public contract moved.
 */
export interface SymbolChange {
  symbol: SymbolId;
  kind: SymbolKind;
  change: ChangeKind;
  /** All hunks that map to this symbol. Empty for a pure rename/move (see `bucket-mechanical`). */
  hunks: DiffHunk[];
  /** Signature text before the change. Undefined if the symbol did not exist at base (kind: 'added'). */
  signatureBefore?: string;
  /** Signature text after the change. Undefined if the symbol no longer exists at head (kind: 'removed'). */
  signatureAfter?: string;
}
