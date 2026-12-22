import type { Edge } from './edge.js';
import type { Side } from './side.js';
import type { SourcePosition } from './source-position.js';

/**
 * One place where an edge is made. In TypeScript code: a callee's name (the
 * whole callee when it has none, as `handlers[key]` or, in code that does
 * not parse, `foo.`), a type's name, a name used as a value, a literal or
 * run-time key, or a name in a pattern. In an Angular template: the name of
 * the member a binding calls, reads or writes. For a class's link to its own
 * template or styles: the `templateUrl`, `styleUrl` or `styleUrls` string,
 * quotes included.
 *
 * Without `filePath`, its line and column are in the file of `edge.from` on
 * `side`: on head, `edge.from.filePath`; on base, that file's base path. For
 * a renamed file that path is not in the `Edge`, and `from` may have no
 * change of its own: it is the `oldFilePath` on the file's `SymbolChange`
 * and `MechanicalChange` entries (same `repoId`, and `symbol.filePath` or
 * `filePath` equal to `edge.from.filePath`), which every one of them
 * carries.
 */
export interface EdgeUse {
  side: Side;
  /**
   * Present only when the use is not in `edge.from`'s file: in the template
   * file of a template one class links, which is named in the class's file.
   * The repo-relative path on the use's own `side`, so a base use in a
   * renamed template gives its base path; unlike `SymbolId.filePath` and
   * `DiffHunk.filePath`, which are head-side paths.
   */
  filePath?: string;
  start: SourcePosition;
  /**
   * Just past the use's last character. Equal to `start` only where a
   * type's name is missing, in code that does not parse (`<>`, `x: = 1`):
   * the use marks that point, so show it as a mark on its line, since
   * there is nothing to highlight.
   */
  end: SourcePosition;
  /**
   * Present, as `false`, only when the use's own place in a template could
   * not be confirmed (after an escape sequence in an inline template, or an
   * HTML entity earlier in the same binding). `start` and `end` then cover
   * the whole template: the string literal, quotes included, for an inline
   * template; the whole file for a template file.
   */
  exact?: false;
}

/**
 * Every place where one edge is made, for a link or a gap alike.
 */
export interface EdgeUses {
  /**
   * The edge exactly as it is listed elsewhere in the Walkthrough. The JSON
   * is plain, so a consumer matches it field by field.
   */
  edge: Edge;
  /**
   * The edge's uses in `edge.from`'s head code and templates; only when it
   * has none there, its uses in base code and templates. All on one side,
   * and in one file except for a class that links several template files
   * (code Angular rejects). Unique, sorted by `filePath` (a use without one
   * first), then `start`, then `end`, line before column, then an exact use
   * before a not-exact one. Empty only when no place is known: the link
   * from a template or styles file several classes share back to each of
   * them.
   */
  uses: EdgeUse[];
}
