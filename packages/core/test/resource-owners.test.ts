import { describe, expect, it } from 'vitest';
import {
  linkedResources,
  ResourceRole,
  resourceOwners,
  type ResourceLink,
  type SideOwners,
} from '../src/pipeline/resource-owners.js';
import { compareCodePoints } from '../src/util/index.js';

function link(owner: string, role: ResourceRole, path: string): ResourceLink {
  const [filePath = '', name = ''] = owner.split('#');

  return { owner: { filePath, name }, role, path, entries: [] };
}

function brief(result: SideOwners): string[] {
  return [...result.owners.entries()]
    .map(
      ([path, owner]) =>
        `${path} -> ${owner.symbol.filePath}#${owner.symbol.qualifiedName} ${owner.kind} [${owner.usedBy
          .map((user) => `${user.filePath}#${user.qualifiedName}`)
          .join(', ')}]`,
    )
    .sort(compareCodePoints);
}

const identity = (path: string): string => path;

describe('resourceOwners', () => {
  it('gives a file linked by one class to that class', () => {
    const result = resourceOwners(
      [
        link('src/card.ts#Card', ResourceRole.template, 'src/card.html'),
        link('src/card.ts#Card', ResourceRole.styles, 'src/card.css'),
        link('src/card.ts#Card', ResourceRole.styles, 'src/theme.css'),
      ],
      identity,
    );

    expect(brief(result)).toEqual([
      'src/card.css -> src/card.ts#Card.<styles> styles [src/card.ts#Card]',
      'src/card.html -> src/card.ts#Card.<template> template [src/card.ts#Card]',
      'src/theme.css -> src/card.ts#Card.<styles> styles [src/card.ts#Card]',
    ]);
    expect(result.gaps).toEqual([]);
  });

  it('makes a file linked by several classes its own symbol, used by each, sorted', () => {
    const result = resourceOwners(
      [
        link('src/z.ts#Z', ResourceRole.styles, 'src/table.css'),
        link('src/a.ts#B', ResourceRole.styles, 'src/table.css'),
        link('src/a.ts#A', ResourceRole.styles, 'src/table.css'),
      ],
      identity,
    );

    expect(brief(result)).toEqual([
      'src/table.css -> src/table.css#<styles> styles [src/a.ts#A, src/a.ts#B, src/z.ts#Z]',
    ]);
  });

  it('owns nothing and reports a gap when a file has two roles', () => {
    const result = resourceOwners(
      [
        link('src/a.ts#A', ResourceRole.template, 'src/a.html'),
        link('src/a.ts#A', ResourceRole.styles, 'src/a.html'),
        link('src/b.ts#B', ResourceRole.template, 'src/x.html'),
        link('src/c.ts#C', ResourceRole.styles, 'src/x.html'),
      ],
      identity,
    );

    expect(brief(result)).toEqual([]);
    expect(result.gaps).toEqual([
      'src/a.html: linked as both a template and styles by A in src/a.ts',
      'src/x.html: linked as a template and as styles by different classes',
    ]);
  });

  it('names owners and users by their head-side paths, keyed by the side path', () => {
    const renames: Record<string, string> = {
      'src/old.ts': 'src/new.ts',
      'src/old.css': 'src/shared.css',
    };
    const headPathOf = (path: string): string => renames[path] ?? path;
    const result = resourceOwners(
      [
        link('src/old.ts#A', ResourceRole.template, 'src/a.html'),
        link('src/old.ts#A', ResourceRole.styles, 'src/old.css'),
        link('src/b.ts#B', ResourceRole.styles, 'src/old.css'),
      ],
      headPathOf,
    );

    expect(brief(result)).toEqual([
      'src/a.html -> src/new.ts#A.<template> template [src/new.ts#A]',
      'src/old.css -> src/shared.css#<styles> styles [src/b.ts#B, src/new.ts#A]',
    ]);
  });

  it('names gaps by head-side paths', () => {
    const result = resourceOwners(
      [
        link('src/old.ts#A', ResourceRole.template, 'src/old.html'),
        link('src/old.ts#A', ResourceRole.styles, 'src/old.html'),
      ],
      (path) => path.replace('old', 'new'),
    );

    expect(result.gaps).toEqual([
      'src/new.html: linked as both a template and styles by A in src/new.ts',
    ]);
  });

  it('keeps each linking class’s entries in its class file on the side read, for every linked file', () => {
    const result = linkedResources(
      resourceOwners(
        [
          {
            ...link('src/old.ts#A', ResourceRole.styles, 'src/a.css'),
            entries: [{ start: 10, end: 19 }],
          },
          {
            ...link('src/old.ts#A', ResourceRole.styles, 'src/table.css'),
            entries: [{ start: 30, end: 43 }],
          },
          {
            ...link('src/b.ts#B', ResourceRole.styles, 'src/table.css'),
            entries: [
              { start: 40, end: 53 },
              { start: 5, end: 18 },
            ],
          },
        ],
        (path) => (path === 'src/old.ts' ? 'src/new.ts' : path),
      ),
    );

    expect(result.map(({ path, entries }) => ({ path, entries }))).toEqual([
      {
        path: 'src/a.css',
        entries: [
          {
            user: { filePath: 'src/old.ts', qualifiedName: 'A' },
            entries: [{ start: 10, end: 19 }],
          },
        ],
      },
      {
        path: 'src/table.css',
        entries: [
          {
            user: { filePath: 'src/b.ts', qualifiedName: 'B' },
            entries: [
              { start: 5, end: 18 },
              { start: 40, end: 53 },
            ],
          },
          {
            user: { filePath: 'src/old.ts', qualifiedName: 'A' },
            entries: [{ start: 30, end: 43 }],
          },
        ],
      },
    ]);
  });
});
