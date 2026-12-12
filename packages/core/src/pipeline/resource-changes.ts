import {
  ChangeKind,
  FileDiffStatus,
  symbolIdToKey,
  type DiffHunk,
  type FileDiff,
  type SymbolChange,
  type SymbolChangeVariant,
  type SymbolId,
} from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import { sliceHunk, type HunkOwners } from './hunk-slices.js';
import type { LoadedProjects } from './load-projects.js';
import {
  compareLinks,
  compareSymbols,
  nameKey,
  resourceOwners,
  type ResourceLinkReader,
  type ResourceLinks,
  type ResourceOwner,
  type ResourceSymbol,
  type SideOwners,
} from './resource-owners.js';
import { Side } from './side.js';
import { isScriptFile } from './symbol-index.js';
import { reasonKey } from './owner-keys.js';
import { UnattributedReason } from './unattributed-reason.js';
import { sideWarnings } from './unresolved-imports.js';

export interface IndexedSlice {
  hunk: DiffHunk;
  hunkIndex: number;
  sliceIndex: number;
}

export interface ResourceSides {
  base: SideOwners;
  head: SideOwners;
  /** Base path → head path of every renamed file. */
  renames: ReadonlyMap<string, string>;
}

export interface ReadResourceSidesOptions {
  readers: readonly ResourceLinkReader[];
  signal?: AbortSignal;
}

interface Collected {
  symbol: SymbolId;
  kind: ResourceOwner['kind'];
  slices: IndexedSlice[];
}

const NOT_IN_PROJECT = reasonKey(UnattributedReason.notInProject);

function renamesOf(files: readonly FileDiff[]): Map<string, string> {
  return new Map(
    files
      .filter((diff) => diff.status === FileDiffStatus.renamed)
      .map((diff) => [diff.oldPath, diff.newPath]),
  );
}

async function readSide(
  side: LoadedProjects['base'],
  readers: readonly ResourceLinkReader[],
  options: { headPathOf: (path: string) => string; signal?: AbortSignal },
): Promise<ResourceLinks> {
  const read: ResourceLinks = { links: [], gaps: [] };

  for (const reader of readers) {
    const result = await reader(side, options);

    read.links.push(...result.links);
    read.gaps.push(...result.gaps);
  }

  return { links: read.links.sort(compareLinks), gaps: read.gaps.sort(compareCodePoints) };
}

export async function readResourceSides(
  projects: LoadedProjects,
  files: readonly FileDiff[],
  options: ReadResourceSidesOptions,
): Promise<{ sides: ResourceSides; warnings: string[] }> {
  const renames = renamesOf(files);
  const headPathOf = (path: string): string => renames.get(path) ?? path;
  const signal = options.signal !== undefined ? { signal: options.signal } : {};
  const baseLinks = await readSide(projects.base, options.readers, { headPathOf, ...signal });
  const headLinks = await readSide(projects.head, options.readers, {
    headPathOf: (path) => path,
    ...signal,
  });
  const base = resourceOwners(baseLinks.links, headPathOf);
  const head = resourceOwners(headLinks.links, (path) => path);

  return {
    sides: { base, head, renames },
    warnings: sideWarnings([...baseLinks.gaps, ...base.gaps], [...headLinks.gaps, ...head.gaps]),
  };
}

function mixedRenameWarning(diff: FileDiff, sides: ResourceSides): string | undefined {
  const fromScript = isScriptFile(diff.oldPath);

  if (diff.status !== FileDiffStatus.renamed || fromScript === isScriptFile(diff.newPath)) {
    return undefined;
  }

  const side = fromScript ? Side.head : Side.base;
  const owner = fromScript
    ? sides.head.owners.get(diff.newPath)
    : sides.base.owners.get(diff.oldPath);

  return owner === undefined
    ? undefined
    : `${diff.oldPath} → ${diff.newPath}: renamed between a linked ${owner.kind} file and a script file; its ${side} lines are not attributed to ${nameKey(owner.symbol)}`;
}

export function mixedRenameWarnings(files: readonly FileDiff[], sides: ResourceSides): string[] {
  return files
    .map((diff) => mixedRenameWarning(diff, sides))
    .filter((warning) => warning !== undefined);
}

function mergeUsers(left: ResourceSymbol[], right: ResourceSymbol[]): ResourceSymbol[] {
  const users = new Map([...left, ...right].map((user) => [nameKey(user), user]));

  return [...users.values()].sort(compareSymbols);
}

function bySymbol(side: SideOwners): Map<string, ResourceOwner> {
  const owners = new Map<string, ResourceOwner>();

  for (const owner of side.owners.values()) {
    const key = nameKey(owner.symbol);
    const known = owners.get(key);

    owners.set(
      key,
      known === undefined
        ? owner
        : {
            ...known,
            usedBy: mergeUsers(known.usedBy, owner.usedBy),
            users: mergeUsers(known.users, owner.users),
          },
    );
  }

  return owners;
}

function continues(base: ResourceOwner, head: ResourceOwner): boolean {
  return (
    base.kind === head.kind &&
    base.usedBy.some((user) => head.usedBy.some((other) => nameKey(user) === nameKey(other)))
  );
}

function compareSlices(left: IndexedSlice, right: IndexedSlice): number {
  return (
    compareCodePoints(left.hunk.filePath, right.hunk.filePath) ||
    left.hunkIndex - right.hunkIndex ||
    left.sliceIndex - right.sliceIndex
  );
}

function variantOf(inBase: boolean, inHead: boolean): SymbolChangeVariant {
  if (inBase && inHead) {
    return { change: ChangeKind.modified, signature: '' };
  }

  return inHead
    ? { change: ChangeKind.added, signatureAfter: '' }
    : { change: ChangeKind.removed, signatureBefore: '' };
}

export class ResourceChanges {
  private readonly collected = new Map<string, Collected>();
  private readonly baseBySymbol: Map<string, ResourceOwner>;
  private readonly headBySymbol: Map<string, ResourceOwner>;
  private readonly basePaths: Map<string, string>;
  private readonly continued = new Set<string>();

  constructor(private readonly sides: ResourceSides) {
    this.baseBySymbol = bySymbol(sides.base);
    this.headBySymbol = bySymbol(sides.head);
    this.basePaths = new Map([...sides.renames].map(([oldPath, newPath]) => [newPath, oldPath]));
  }

  collect(diff: FileDiff): IndexedSlice[] {
    const known = new Map<string, Collected>();
    const owners = this.hunkOwners(diff, known);
    const unowned: IndexedSlice[] = [];

    diff.hunks.forEach((hunk, hunkIndex) => {
      sliceHunk(hunk, owners).forEach((slice, sliceIndex) => {
        const indexed = { hunk: slice.hunk, hunkIndex, sliceIndex };
        const owner = known.get(slice.owner);

        if (owner === undefined) {
          unowned.push(indexed);
        } else {
          const collected = this.collected.get(slice.owner) ?? { ...owner, slices: [] };

          collected.slices.push(indexed);
          this.collected.set(slice.owner, collected);
        }
      });
    });

    return unowned;
  }

  changes(): SymbolChange[] {
    return [...this.collected.values()].map(({ symbol, kind, slices }) => {
      const key = nameKey(symbol);
      const oldFilePath = this.basePaths.get(symbol.filePath);

      return {
        symbol,
        kind,
        hunks: [...slices].sort(compareSlices).map((slice) => slice.hunk),
        ...(oldFilePath !== undefined ? { oldFilePath } : {}),
        ...variantOf(
          this.baseBySymbol.has(key) || this.continued.has(key),
          this.headBySymbol.has(key),
        ),
      };
    });
  }

  usedBy(symbol: SymbolId): SymbolId[] {
    const key = nameKey(symbol);
    const owner = this.headBySymbol.get(key) ?? this.baseBySymbol.get(key);

    return (owner?.usedBy ?? []).map((user) => ({ repoId: symbol.repoId, ...user }));
  }

  private hunkOwners(diff: FileDiff, known: Map<string, Collected>): HunkOwners {
    const base =
      diff.status === FileDiffStatus.added ? undefined : this.sides.base.owners.get(diff.oldPath);
    const head =
      diff.status === FileDiffStatus.deleted ? undefined : this.sides.head.owners.get(diff.newPath);

    const remember = (owner: ResourceOwner | undefined): string => {
      if (owner === undefined) {
        return NOT_IN_PROJECT;
      }

      const symbol = { repoId: diff.repoId, ...owner.symbol };
      const key = symbolIdToKey(symbol);

      known.set(key, { symbol, kind: owner.kind, slices: [] });

      return key;
    };

    const contextKey = remember(diff.status === FileDiffStatus.deleted ? base : head);
    const continued = base !== undefined && head !== undefined && continues(base, head);

    if (continued) {
      this.continued.add(nameKey(head.symbol));
    }

    return {
      changed: (side) => remember(side === Side.base && !continued ? base : head),
      context: () => contextKey,
    };
  }
}
