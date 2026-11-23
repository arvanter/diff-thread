/** Identifies one declaration: function, method, class, interface, type alias, enum or exported variable. */
export interface SymbolId {
  /** Matches a `RepoRef.id` in the same Walkthrough. */
  repoId: string;
  /** Repo-relative, forward slashes. */
  filePath: string;
  /** Qualified by enclosing class or namespace, e.g. `OrderService.placeOrder`. */
  qualifiedName: string;
}

export function symbolIdToKey(id: SymbolId): string {
  return `${id.repoId}:${id.filePath}#${id.qualifiedName}`;
}

export type SymbolKind =
  'function' | 'method' | 'class' | 'interface' | 'type-alias' | 'enum' | 'variable';
