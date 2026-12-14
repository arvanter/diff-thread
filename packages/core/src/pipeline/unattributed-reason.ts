import { MechanicalReason } from '../types/index.js';

export const UnattributedReason = {
  notInProject: MechanicalReason.notInProject,
  outsideDeclarations: MechanicalReason.outsideDeclarations,
} as const;

export type UnattributedReason = (typeof UnattributedReason)[keyof typeof UnattributedReason];
