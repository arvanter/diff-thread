import { SymbolKind } from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import type { LoadedSide } from './load-projects.js';

export const ResourceRole = { template: SymbolKind.template, styles: SymbolKind.styles } as const;

export type ResourceRole = (typeof ResourceRole)[keyof typeof ResourceRole];

export function isResourceRole(kind: string): kind is ResourceRole {
  return Object.values<string>(ResourceRole).includes(kind);
}

export interface ResourceLink {
  /** The linking class: its path on the side read, and its name. */
  owner: { filePath: string; name: string };
  role: ResourceRole;
  /** Repo-relative path of the linked file on the side read. */
  path: string;
}

export interface ResourceLinks {
  /** Sorted by owner path, owner name, role, then path, by code point. */
  links: ResourceLink[];
  /** References that could not be linked, one line each, sorted by code point. */
  gaps: string[];
}

export interface ResourceLinkOptions {
  /** Maps a path on the side read to its head-side path, for gap text. Defaults to the identity. */
  headPathOf?: (path: string) => string;
  signal?: AbortSignal;
}

export type ResourceLinkReader = (
  side: LoadedSide,
  options?: ResourceLinkOptions,
) => Promise<ResourceLinks>;

export interface ResourceSymbol {
  /** Head-side path of the file the symbol is named in. */
  filePath: string;
  qualifiedName: string;
}

export interface ResourceOwner {
  symbol: ResourceSymbol;
  kind: ResourceRole;
  /** The linking classes, by head-side path then name, by code point. */
  usedBy: ResourceSymbol[];
}

export interface SideOwners {
  /** Keyed by the resource's path on the side read. */
  owners: Map<string, ResourceOwner>;
  gaps: string[];
}

type HeadPathOf = (path: string) => string;

export function compareSymbols(left: ResourceSymbol, right: ResourceSymbol): number {
  return (
    compareCodePoints(left.filePath, right.filePath) ||
    compareCodePoints(left.qualifiedName, right.qualifiedName)
  );
}

export function compareLinks(left: ResourceLink, right: ResourceLink): number {
  return (
    compareCodePoints(left.owner.filePath, right.owner.filePath) ||
    compareCodePoints(left.owner.name, right.owner.name) ||
    compareCodePoints(left.role, right.role) ||
    compareCodePoints(left.path, right.path)
  );
}

function linksByPath(links: readonly ResourceLink[]): Map<string, ResourceLink[]> {
  const byPath = new Map<string, ResourceLink[]>();

  for (const link of links) {
    byPath.set(link.path, [...(byPath.get(link.path) ?? []), link]);
  }

  return byPath;
}

function usersOf(links: readonly ResourceLink[], headPathOf: HeadPathOf): ResourceSymbol[] {
  const users = new Map<string, ResourceSymbol>();

  for (const { owner } of links) {
    const user = { filePath: headPathOf(owner.filePath), qualifiedName: owner.name };

    users.set(JSON.stringify(user), user);
  }

  return [...users.values()].sort(compareSymbols);
}

function ownerOf(
  path: string,
  links: readonly ResourceLink[],
  headPathOf: HeadPathOf,
): ResourceOwner | { gap: string } {
  const roles = [...new Set(links.map((link) => link.role))].sort(compareCodePoints);
  const usedBy = usersOf(links, headPathOf);
  const [role] = roles;
  const [user] = usedBy;

  if (role === undefined || user === undefined) {
    throw new Error(`no links for ${path}`);
  }

  if (roles.length > 1) {
    return {
      gap:
        usedBy.length === 1
          ? `${headPathOf(path)}: linked as both a template and styles by ${user.qualifiedName} in ${user.filePath}`
          : `${headPathOf(path)}: linked as a template and as styles by different classes`,
    };
  }

  const symbol =
    usedBy.length === 1
      ? { filePath: user.filePath, qualifiedName: `${user.qualifiedName}.<${role}>` }
      : { filePath: headPathOf(path), qualifiedName: `<${role}>` };

  return { symbol, kind: role, usedBy };
}

export function resourceOwners(links: readonly ResourceLink[], headPathOf: HeadPathOf): SideOwners {
  const owners = new Map<string, ResourceOwner>();
  const gaps: string[] = [];

  for (const [path, pathLinks] of linksByPath(links)) {
    const owner = ownerOf(path, pathLinks, headPathOf);

    if ('gap' in owner) {
      gaps.push(owner.gap);
    } else {
      owners.set(path, owner);
    }
  }

  return { owners, gaps: gaps.sort(compareCodePoints) };
}
