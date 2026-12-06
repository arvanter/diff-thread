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

export const ChangeKind = {
  added: 'added',
  removed: 'removed',
  modified: 'modified',
  signatureChanged: 'signature-changed',
} as const;

export type ChangeKind = (typeof ChangeKind)[keyof typeof ChangeKind];

export type SymbolChangeVariant =
  | { change: typeof ChangeKind.added; signatureAfter: string }
  | { change: typeof ChangeKind.removed; signatureBefore: string }
  | { change: typeof ChangeKind.modified; signature: string }
  | {
      change: typeof ChangeKind.signatureChanged;
      signatureBefore: string;
      signatureAfter: string;
    };

interface SymbolChangeBase {
  symbol: SymbolId;
  kind: SymbolKind;
  /** Never empty; a hunk may be a slice of a diff hunk. */
  hunks: DiffHunk[];
  /** Base-side path of `symbol.filePath`, present only when that file was renamed. */
  oldFilePath?: string;
}

/**
 * One changed symbol. Signatures are the declaration's printed syntax
 * without its body; a `module`, `template` or `styles` symbol's signature
 * is empty, so it is never `signature-changed`. A `template` or `styles`
 * symbol's hunks are in its linked files, which may differ from
 * `symbol.filePath`. A pure rename produces no `SymbolChange`.
 */
export type SymbolChange = SymbolChangeBase & SymbolChangeVariant;
