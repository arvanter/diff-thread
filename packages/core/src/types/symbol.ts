/**
 * Stable identifier for a single declaration (function, method, class,
 * interface, type alias, enum, or exported variable).
 *
 * Deliberately a plain data structure rather than an opaque string: the
 * repo id is a first-class field (not smuggled into the file path) so that
 * multi-repo merging — joining two Walkthroughs into one view — never
 * requires reparsing or reshaping this type. `filePath` is relative to
 * `RepoRef.root` so SymbolIds survive a repo being checked out to a
 * different absolute path (e.g. the base-ref worktree vs. the working
 * tree).
 */
export interface SymbolId {
  /** Matches a `RepoRef.id` in the same Walkthrough. */
  repoId: string;
  /** Path to the file, relative to the repo root, using forward slashes. */
  filePath: string;
  /**
   * Fully qualified name within the file, e.g. `OrderService.placeOrder`
   * for a method, or `formatCurrency` for a top-level function. Qualified
   * by enclosing class/namespace so overloaded or nested names stay unique
   * within the file.
   */
  qualifiedName: string;
}

/** Render a SymbolId as a single stable string key, e.g. for Map/Set keys or snapshot output. */
export function symbolIdToKey(id: SymbolId): string {
  return `${id.repoId}:${id.filePath}#${id.qualifiedName}`;
}

/** The kind of declaration a SymbolId points at. */
export type SymbolKind =
  'function' | 'method' | 'class' | 'interface' | 'type-alias' | 'enum' | 'variable';
