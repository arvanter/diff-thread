/** Why an edge's target could not be resolved statically. */
export const UnresolvedReason = {
  interfaceMember: 'interface-member',
  abstractMember: 'abstract-member',
  injectionToken: 'injection-token',
  callbackParameter: 'callback-parameter',
  callbackProperty: 'callback-property',
  localVariable: 'local-variable',
  dynamicPropertyAccess: 'dynamic-property-access',
  anyTyped: 'any-typed',
  noSymbol: 'no-symbol',
  /** The import's module specifier resolves to no file. */
  unresolvedImport: 'unresolved-import',
  /** The import resolves to a package whose own re-export of the name resolves to no file. */
  dependencyImportUnresolved: 'dependency-import-unresolved',
  /** A component template binding names no member of a class that uses the template. */
  templateMember: 'template-member',
} as const;

export type UnresolvedReason = (typeof UnresolvedReason)[keyof typeof UnresolvedReason];
