import type { SymbolId, SymbolKind } from './symbol.js';

/**
 * One unified-diff hunk. Start lines are 1-based; a side with zero lines
 * starts at the line after which the change sits, which may be 0.
 */
export interface DiffHunk {
  repoId: string;
  /** Head-side path, or base-side for a deleted file. Repo-relative, forward slashes. */
  filePath: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  /** Each line starts with `' '`, `'+'` or `'-'`. */
  lines: string[];
  oldNoNewlineAtEnd: boolean;
  newNoNewlineAtEnd: boolean;
}

export type ChangeKind = 'added' | 'removed' | 'modified' | 'signature-changed';

export interface SymbolChange {
  symbol: SymbolId;
  kind: SymbolKind;
  change: ChangeKind;
  /** Empty for a pure rename or move. */
  hunks: DiffHunk[];
  signatureBefore?: string;
  signatureAfter?: string;
}
