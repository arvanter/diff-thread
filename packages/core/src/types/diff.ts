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

export type SymbolChangeVariant =
  | { change: 'added'; signatureAfter: string }
  | { change: 'removed'; signatureBefore: string }
  | { change: 'modified'; signature: string }
  | { change: 'signature-changed'; signatureBefore: string; signatureAfter: string };

export type ChangeKind = SymbolChangeVariant['change'];

interface SymbolChangeBase {
  symbol: SymbolId;
  kind: SymbolKind;
  /** Never empty; a hunk may be a slice of a diff hunk. */
  hunks: DiffHunk[];
  /** Base-side path, present only when the file was renamed. */
  oldFilePath?: string;
}

/**
 * One changed symbol. Signatures are the declaration's printed syntax
 * without its body; a `module` symbol's signature is empty, so it is never
 * `signature-changed`. A pure rename produces no `SymbolChange`.
 */
export type SymbolChange = SymbolChangeBase & SymbolChangeVariant;
