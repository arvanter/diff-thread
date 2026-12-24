import type { SymbolId } from '../types/index.js';

/** Whether a symbol is this one, or written inside it: a member of a class or a namespace. */
export function isUnder(symbol: SymbolId, outer: SymbolId): boolean {
  return (
    symbol.repoId === outer.repoId &&
    symbol.filePath === outer.filePath &&
    (symbol.qualifiedName === outer.qualifiedName ||
      symbol.qualifiedName.startsWith(`${outer.qualifiedName}.`))
  );
}
