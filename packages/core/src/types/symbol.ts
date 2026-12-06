/**
 * Identifies one symbol: a module-level declaration (exported or not), a
 * namespace member, a class member, or a file's loose top-level logic.
 */
export interface SymbolId {
  /** Matches a `RepoRef.id` in the same Walkthrough. */
  repoId: string;
  /** Repo-relative, forward slashes. Head-side path, or base-side for a deleted file. */
  filePath: string;
  /**
   * The declared name, qualified by enclosing namespaces and class:
   * `OrderService.placeOrder`, `A.B.f`, `'module-name'.f`, `global.f`.
   * `default` for an unnamed default export, `constructor` for a class
   * constructor, `<module>` for the file's loose top-level logic.
   * Declarations sharing a name in one file (overloads, an accessor pair,
   * merged declarations) are one symbol. The template and style files a
   * class links to are `Class.<template>` and `Class.<styles>`, with
   * `filePath` the class's file; a file linked by several classes is
   * `<template>` or `<styles>`, with `filePath` the linked file itself.
   */
  qualifiedName: string;
}

export function symbolIdToKey(id: SymbolId): string {
  return `${id.repoId}:${id.filePath}#${id.qualifiedName}`;
}

export const SymbolKind = {
  function: 'function',
  method: 'method',
  class: 'class',
  interface: 'interface',
  typeAlias: 'type-alias',
  enum: 'enum',
  variable: 'variable',
  property: 'property',
  module: 'module',
  template: 'template',
  styles: 'styles',
} as const;

export type SymbolKind = (typeof SymbolKind)[keyof typeof SymbolKind];
