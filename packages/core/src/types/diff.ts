import type { SymbolId, SymbolKind } from './symbol.js';

/**
 * One unified-diff hunk. Start lines are 1-based; a side with zero lines
 * starts at the line after which the change sits, which may be 0. When a
 * hunk is sliced, an unchanged line can appear in two slices; a changed
 * line never does.
 */
export interface DiffHunk {
  repoId: string;
  /** Head-side path, or base-side for a deleted file. Repo-relative, forward slashes. */
  filePath: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  /** Each line starts with a `DiffLineMarker`. */
  lines: string[];
  oldNoNewlineAtEnd: boolean;
  newNoNewlineAtEnd: boolean;
}

export const DiffLineMarker = { added: '+', removed: '-', unchanged: ' ' } as const;

export type DiffLineMarker = (typeof DiffLineMarker)[keyof typeof DiffLineMarker];

/** Whether a hunk line holds nothing but whitespace after its marker. */
export function isBlankDiffLine(text: string): boolean {
  return !/\S/u.test(text.slice(1));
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
  /**
   * A hunk may be a slice of a diff hunk. Empty when no changed line is the
   * symbol's own: it was commented out or back in, say, or the changed line
   * is listed under another symbol.
   */
  hunks: DiffHunk[];
  /**
   * 1-based line of the symbol's first declaration, counting `\n` only, in
   * `symbol.filePath` on the head side, or on the base side (`oldFilePath`
   * when set) for a `removed` symbol. Present exactly when `hunks` is empty. A
   * `module` symbol has no declaration: it is its first top-level statement
   * that belongs to no other symbol, or a line several symbols share.
   */
  line?: number;
  /** Base-side path of `symbol.filePath`, present only when that file was renamed. */
  oldFilePath?: string;
}

/**
 * One changed symbol. Signatures are the declaration's printed syntax
 * without its body; a `module`, `template` or `styles` symbol's signature
 * is empty, so it is never `signature-changed`. A `template` or `styles`
 * symbol's hunks are in its linked files, which may differ from
 * `symbol.filePath`. A changed line is listed under one symbol only, so a
 * change can have no hunks and only a `line`. A pure rename produces no
 * `SymbolChange`.
 */
export type SymbolChange = SymbolChangeBase & SymbolChangeVariant;

/**
 * The line numbers of a hunk's changed lines: removed lines on the base
 * side, added lines on the head side. A side with zero lines starts after
 * its start line, as `DiffHunk` describes.
 */
export function changedLineNumbers(hunk: DiffHunk): { base: number[]; head: number[] } {
  const numbers: { base: number[]; head: number[] } = { base: [], head: [] };
  let oldLine = hunk.oldLines === 0 ? hunk.oldStart + 1 : hunk.oldStart;
  let newLine = hunk.newLines === 0 ? hunk.newStart + 1 : hunk.newStart;

  for (const text of hunk.lines) {
    if (text.startsWith(DiffLineMarker.removed)) {
      numbers.base.push(oldLine);
      oldLine += 1;
    } else if (text.startsWith(DiffLineMarker.added)) {
      numbers.head.push(newLine);
      newLine += 1;
    } else {
      oldLine += 1;
      newLine += 1;
    }
  }

  return numbers;
}
