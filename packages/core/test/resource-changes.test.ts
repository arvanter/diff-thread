import { describe, expect, it } from 'vitest';
import { ResourceChanges } from '../src/pipeline/resource-changes.js';
import {
  ResourceRole,
  type ResourceOwner,
  type SideOwners,
} from '../src/pipeline/resource-owners.js';

const shared = { filePath: 'src/p.css', qualifiedName: '<styles>' };

function owner(user: string): ResourceOwner {
  return {
    symbol: shared,
    kind: ResourceRole.styles,
    shared: true,
    usedBy: [{ filePath: `src/${user}.ts`, qualifiedName: user.toUpperCase() }],
    users: [{ filePath: `src/${user}.ts`, qualifiedName: user.toUpperCase() }],
    entries: [
      {
        user: { filePath: `src/${user}.ts`, qualifiedName: user.toUpperCase() },
        entries: [{ start: 0, end: 9 }],
      },
    ],
  };
}

function side(owners: [string, ResourceOwner][]): SideOwners {
  return { owners: new Map(owners), gaps: [] };
}

describe('ResourceChanges', () => {
  it('combines the users of base files that share one head-side symbol, in any order', () => {
    const empty = side([]);
    const usedBy = (owners: [string, ResourceOwner][]): string[] =>
      new ResourceChanges({ base: side(owners), head: empty, renames: new Map() })
        .usedBy({ repoId: 'repo', ...shared })
        .map((user) => `${user.filePath}#${user.qualifiedName}`);
    const deleted: [string, ResourceOwner] = ['src/p.css', owner('b')];
    const renamed: [string, ResourceOwner] = ['src/q.css', owner('a')];

    expect(usedBy([deleted, renamed])).toEqual(['src/a.ts#A', 'src/b.ts#B']);
    expect(usedBy([renamed, deleted])).toEqual(['src/a.ts#A', 'src/b.ts#B']);
  });
});
