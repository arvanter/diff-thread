import type { Side } from './side.js';
import type { SymbolId } from './symbol.js';

/** A run of whole lines in one file. Lines are 1-based and count `\n` only, as git counts them. */
export interface CodeRange {
  side: Side;
  /** The file's repo-relative path on `side`, with forward slashes: on base, a renamed file's old path. */
  filePath: string;
  startLine: number;
  /** The last line, included. */
  endLine: number;
}

/** Every place where one symbol's code is written, on both sides. */
export interface SymbolRanges {
  symbol: SymbolId;
  /**
   * The lines of the symbol's declarations, doc comments included; a
   * class's include its members. For a `<template>` or `<styles>` symbol,
   * all lines of each linked file. A side without a range doesn't have the
   * symbol, or has it in a file outside the project. Empty only when no
   * line is known: a `<module>` symbol whose file has no top-level code of
   * its own, such as a JavaScript file of `@typedef`s, or a linked file
   * that could not be read. Sorted by `side`, then `filePath`, by code
   * point, then `startLine`; ranges in one file on one side neither overlap
   * nor touch.
   */
  ranges: CodeRange[];
}
