export const UnattributedReason = {
  notInProject: 'not-in-project',
  outsideDeclarations: 'outside-declarations',
} as const;

export type UnattributedReason = (typeof UnattributedReason)[keyof typeof UnattributedReason];
