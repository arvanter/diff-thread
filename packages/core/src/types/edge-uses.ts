import type { Edge } from './edge.js';
import type { Side } from './side.js';
import type { SourcePosition } from './source-position.js';

/**
 * One place in TypeScript code where an edge is made: a callee's name (the
 * whole callee when it has none, as `handlers[key]` or, in code that does
 * not parse, `foo.`), a type's name, a name used as a value, a literal or
 * run-time key, or a name in a pattern. Its line and column are in the
 * file of `edge.from` on `side`: on head, `edge.from.filePath`; on base,
 * that file's base path. For a renamed file that path is not in the
 * `Edge`, and `from` may have no change of its own: it is the
 * `oldFilePath` on the file's `SymbolChange` and `MechanicalChange` entries
 * (same `repoId`, and `symbol.filePath` or `filePath` equal to
 * `edge.from.filePath`), which every one of them carries.
 */
export interface EdgeUse {
  side: Side;
  start: SourcePosition;
  /**
   * Just past the use's last character. Equal to `start` only where a
   * type's name is missing, in code that does not parse (`<>`, `x: = 1`):
   * the use marks that point, so show it as a mark on its line, since
   * there is nothing to highlight.
   */
  end: SourcePosition;
}

/**
 * Every place in TypeScript code where one edge is made, for a link or a
 * gap alike.
 */
export interface EdgeUses {
  /**
   * The edge exactly as it is listed elsewhere in the Walkthrough. The JSON
   * is plain, so a consumer matches it field by field.
   */
  edge: Edge;
  /**
   * The edge's uses in `edge.from`'s head code; only when it has none
   * there, its uses in base code. Never empty, all on one side, unique by
   * `start` and `end`, sorted by `start`, then `end`, line before column.
   */
  uses: EdgeUse[];
}
