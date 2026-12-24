import { SymbolKind } from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import type { LoadedSide } from './load-projects.js';
import { compareSpans, type Span } from './symbol-index.js';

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
  /** Offsets of each decorator string naming the file, quotes included, in the class file on the side read; by start. */
  entries: Span[];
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

/** Where one linking class names a linked file. */
export interface UserEntries {
  /** The linking class, with its path on the side read. */
  user: ResourceSymbol;
  /** Offsets in the class file on the side read, by start. */
  entries: Span[];
}

export interface ResourceOwner {
  symbol: ResourceSymbol;
  kind: ResourceRole;
  /** Linked by more than one class, so named after the file rather than a class. */
  shared: boolean;
  /** The linking classes, by head-side path then name, by code point. */
  usedBy: ResourceSymbol[];
  /** The linking classes with their paths on the side read, by that path then name. */
  users: ResourceSymbol[];
  /** One per user, in the order of `users`. */
  entries: UserEntries[];
}

export interface LinkedResource {
  /** Repo-relative path of the linked file on the side read. */
  path: string;
  kind: ResourceRole;
  shared: boolean;
  /** The template or styles symbol, named as in the mapper's changes (head-side paths). */
  symbol: ResourceSymbol;
  /** The linking classes with their paths on the side read, by that path then name. */
  users: ResourceSymbol[];
  /** One per user, in the order of `users`. */
  entries: UserEntries[];
}

/** Every linked file of each side, sorted by path, by code point. */
export interface LinkedResources {
  base: LinkedResource[];
  head: LinkedResource[];
}

export interface SideOwners {
  /** Keyed by the resource's path on the side read. */
  owners: Map<string, ResourceOwner>;
  gaps: string[];
}

type HeadPathOf = (path: string) => string;

/** `path#name`: one key per symbol or class, for lookups and warning text. */
export function nameKey(symbol: ResourceSymbol): string {
  return `${symbol.filePath}#${symbol.qualifiedName}`;
}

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

function entriesOf(links: readonly ResourceLink[]): UserEntries[] {
  const byUser = new Map<string, UserEntries>();

  for (const { owner, entries } of links) {
    const user = { filePath: owner.filePath, qualifiedName: owner.name };
    const known = byUser.get(nameKey(user)) ?? { user, entries: [] };

    byUser.set(nameKey(user), { user, entries: [...known.entries, ...entries] });
  }

  return [...byUser.values()]
    .map(({ user, entries }) => ({ user, entries: [...entries].sort(compareSpans) }))
    .sort((left, right) => compareSymbols(left.user, right.user));
}

function ownerOf(
  path: string,
  links: readonly ResourceLink[],
  headPathOf: HeadPathOf,
): ResourceOwner | { gap: string } {
  const roles = [...new Set(links.map((link) => link.role))].sort(compareCodePoints);
  const usedBy = usersOf(links, headPathOf);
  const users = usersOf(links, (sidePath) => sidePath);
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

  const shared = usedBy.length > 1;
  const symbol = shared
    ? { filePath: headPathOf(path), qualifiedName: `<${role}>` }
    : { filePath: user.filePath, qualifiedName: `${user.qualifiedName}.<${role}>` };

  return { symbol, kind: role, shared, usedBy, users, entries: entriesOf(links) };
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

export function continues(
  base: Pick<ResourceOwner, 'kind' | 'usedBy'>,
  head: Pick<ResourceOwner, 'kind' | 'usedBy'>,
): boolean {
  return (
    base.kind === head.kind &&
    base.usedBy.some((user) => head.usedBy.some((other) => nameKey(user) === nameKey(other)))
  );
}

export function linkedResources(side: SideOwners): LinkedResource[] {
  return [...side.owners.entries()]
    .map(([path, owner]) => ({
      path,
      kind: owner.kind,
      shared: owner.shared,
      symbol: owner.symbol,
      users: owner.users,
      entries: owner.entries,
    }))
    .sort((left, right) => compareCodePoints(left.path, right.path));
}
