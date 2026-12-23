import { SCHEMA_VERSION, type ReviewPackage, type Walkthrough } from '@diffthread/core';

export const EMPTY_WALKTHROUGH: Walkthrough = {
  schemaVersion: SCHEMA_VERSION,
  repos: [{ id: 'my-repo' }],
  stories: [],
  mechanicalChanges: [],
  testChanges: [],
  unresolvedTestImports: [],
  context: { symbols: [], edges: [], frontier: [] },
  unresolvedEdges: [],
  edgeUses: [],
  facts: [],
  symbolRanges: [],
  unclassifiedChanges: [],
  metadata: {
    baseRef: 'main',
    headRef: 'HEAD',
    baseCommit: 'a',
    headCommit: 'b',
    project: 'tsconfig.json',
    warnings: [],
  },
};

export const EMPTY_PACKAGE: ReviewPackage = {
  walkthrough: EMPTY_WALKTHROUGH,
  sources: [],
  setAside: [],
};
