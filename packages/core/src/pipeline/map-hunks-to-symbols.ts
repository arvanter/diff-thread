import {
  ChangeKind,
  changedLineNumbers,
  FileDiffStatus,
  SymbolKind,
  type DiffHunk,
  type FileDiff,
  type SymbolChange,
  type SymbolChangeVariant,
  type SymbolId,
} from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import {
  ownerOfLine,
  sliceHunk,
  symbolsTouchingLine,
  type HunkOwners,
  type LineOwner,
} from './hunk-slices.js';
import type { LoadedProjects } from './load-projects.js';
import { declaredLine, linelessSymbols, type FileSides } from './lineless-symbols.js';
import { nextTurn } from './next-turn.js';
import { nestedNames } from './own-tokens.js';
import { hasSameSignature, parsedSide, type ParsedSide } from './parsed-side.js';
import { signatureText } from './signature-text.js';
import { readAngularResourceLinks } from './angular-resource-links.js';
import { mixedRenameWarnings, readResourceSides, ResourceChanges } from './resource-changes.js';
import {
  isResourceRole,
  linkedResources,
  type LinkedResources,
  type ResourceLinkReader,
} from './resource-owners.js';
import { reasonKey, symbolKey } from './owner-keys.js';
import { UnattributedReason } from './unattributed-reason.js';
import { isScriptFile } from './file-rules.js';
import type { SymbolEntry } from './symbol-index.js';

export interface MapHunksToSymbolsOptions {
  projects: LoadedProjects;
  files: FileDiff[];
  signal?: AbortSignal;
}

export { UnattributedReason } from './unattributed-reason.js';
export type { LinkedResource, LinkedResources } from './resource-owners.js';

export interface UnattributedHunk {
  /** A diff hunk, or the slice of one that no symbol owns. */
  hunk: DiffHunk;
  reason: UnattributedReason;
}

export interface MapHunksToSymbolsResult {
  /**
   * Symbols with a changed line of their own, and symbols that differ without one, which have no hunks.
   * Sorted by file path, then qualified name, by code point; then removed, added, modified, signature-changed; then old file path.
   */
  changes: SymbolChange[];
  /**
   * Symbols whose own tokens, signature and members are unchanged: only whitespace or line breaks moved.
   * Sorted as `changes`.
   */
  formattingOnly: SymbolChange[];
  /** Sorted by file path, then new start, then old start, then reason. */
  unattributedHunks: UnattributedHunk[];
  /** Each template or styles symbol in `changes`, sorted as `changes`, with the classes that link it. */
  resourceOwners: { symbol: SymbolId; usedBy: SymbolId[] }[];
  /** Every template and style file linked on each side, read on every run. */
  linkedResources: LinkedResources;
  /** Template and style references that could not be linked, labelled with their sides. Sorted by code point. */
  warnings: string[];
}

interface FileContext extends FileSides {
  path: string;
  symbolsInSameOrder: boolean;
}

interface OwnedSlice {
  hunk: DiffHunk;
  hunkIndex: number;
  sliceIndex: number;
}

interface OrderedUnattributed extends UnattributedHunk {
  hunkIndex: number;
  sliceIndex: number;
}

type Owner = LineOwner | { reason: typeof UnattributedReason.notInProject };

interface OwnedSlices {
  owner: Owner;
  slices: OwnedSlice[];
}

function spanOrder(side: ParsedSide, shared: ReadonlySet<string>): string[] {
  const names = side.entries
    .flatMap((entry) => entry.spans.map((span) => ({ name: entry.qualifiedName, span })))
    .filter(({ name }) => shared.has(name))
    .sort(
      (left, right) =>
        left.span.start - right.span.start ||
        right.span.end - left.span.end ||
        compareCodePoints(left.name, right.name),
    )
    .map(({ name }) => name);

  return names.filter((name, position) => name !== names[position - 1]);
}

function symbolsInSameOrder(base: ParsedSide, head: ParsedSide): boolean {
  const headNames = new Set(head.entries.map((entry) => entry.qualifiedName));
  const shared = new Set(
    base.entries.map((entry) => entry.qualifiedName).filter((name) => headNames.has(name)),
  );

  return JSON.stringify(spanOrder(base, shared)) === JSON.stringify(spanOrder(head, shared));
}

function fileContext(diff: FileDiff, projects: LoadedProjects): FileContext {
  const base = parsedSide(projects.base, diff.oldPath, diff.status !== FileDiffStatus.added);
  const head = parsedSide(projects.head, diff.newPath, diff.status !== FileDiffStatus.deleted);

  return {
    diff,
    path: diff.status === FileDiffStatus.deleted ? diff.oldPath : diff.newPath,
    base,
    head,
    symbolsInSameOrder: symbolsInSameOrder(base, head),
  };
}

function ownerOf(side: ParsedSide, line: number): Owner {
  return side.file === undefined
    ? { reason: UnattributedReason.notInProject }
    : ownerOfLine(side.file, side.entries, line);
}

function keyOf(owner: Owner): string {
  return 'reason' in owner ? reasonKey(owner.reason) : symbolKey(owner.qualifiedName);
}

function hunkOwners(context: FileContext, known: Map<string, Owner>): HunkOwners {
  const contextSide = context.head.file !== undefined ? context.head : context.base;

  const remember = (owner: Owner): string => {
    const key = keyOf(owner);

    known.set(key, owner);

    return key;
  };

  return {
    changed: (side, line) => remember(ownerOf(context[side], line)),
    context: (oldLine, newLine) =>
      contextSide.file === undefined
        ? undefined
        : remember(ownerOf(contextSide, contextSide === context.head ? newLine : oldLine)),
  };
}

function slicesByOwner(context: FileContext): Map<string, OwnedSlices> {
  const byOwner = new Map<string, OwnedSlices>();
  const known = new Map<string, Owner>();
  const owners = hunkOwners(context, known);

  context.diff.hunks.forEach((hunk, hunkIndex) => {
    sliceHunk(hunk, owners).forEach((slice, sliceIndex) => {
      const owner = known.get(slice.owner);

      if (owner === undefined) {
        throw new Error(`no owner recorded for slice key ${slice.owner}`);
      }

      const owned = byOwner.get(slice.owner) ?? { owner, slices: [] };

      owned.slices.push({ hunk: slice.hunk, hunkIndex, sliceIndex });
      byOwner.set(slice.owner, owned);
    });
  });

  return byOwner;
}

function changeOf(
  base: SymbolEntry | undefined,
  head: SymbolEntry | undefined,
): SymbolChangeVariant {
  if (base === undefined) {
    return head === undefined
      ? { change: ChangeKind.modified, signature: '' }
      : { change: ChangeKind.added, signatureAfter: signatureText(head) };
  }

  if (head === undefined) {
    return { change: ChangeKind.removed, signatureBefore: signatureText(base) };
  }

  const signatureBefore = signatureText(base);
  const signatureAfter = signatureText(head);

  return signatureBefore === signatureAfter
    ? { change: ChangeKind.modified, signature: signatureAfter }
    : { change: ChangeKind.signatureChanged, signatureBefore, signatureAfter };
}

function symbolChange(
  context: FileContext,
  qualifiedName: string,
  slices: OwnedSlice[],
): SymbolChange {
  const base = context.base.entry(qualifiedName);
  const head = context.head.entry(qualifiedName);
  const { diff, path } = context;

  return {
    symbol: { repoId: diff.repoId, filePath: path, qualifiedName },
    kind: (head ?? base)?.kind ?? SymbolKind.module,
    hunks: slices.map((slice) => slice.hunk),
    ...(slices.length === 0 ? { line: declaredLine(context, qualifiedName) } : {}),
    ...(diff.oldPath !== path ? { oldFilePath: diff.oldPath } : {}),
    ...changeOf(base, head),
  };
}

function differsOnlyInSpacing({ base, head }: FileContext, qualifiedName: string): boolean {
  return (
    base.ownTokensKey(qualifiedName) === head.ownTokensKey(qualifiedName) &&
    hasSameSignature(base.entry(qualifiedName), head.entry(qualifiedName))
  );
}

function hasSameMembers({ base, head }: FileContext, qualifiedName: string): boolean {
  const membersOn = (side: ParsedSide): string[] => {
    const entry = side.entry(qualifiedName);

    return entry === undefined ? [] : nestedNames(entry, side.entries);
  };

  return JSON.stringify(membersOn(base)) === JSON.stringify(membersOn(head));
}

function touchedOn(side: ParsedSide, lines: number[]): string[] {
  const { file } = side;

  if (file === undefined) {
    return [];
  }

  return lines.flatMap((line) =>
    symbolsTouchingLine(file, side.entries, line).map((entry) => entry.qualifiedName),
  );
}

function isFormattingOnly(
  context: FileContext,
  qualifiedName: string,
  slices: OwnedSlice[],
): boolean {
  const touched = slices.flatMap(({ hunk }) => {
    const lines = changedLineNumbers(hunk);

    return [...touchedOn(context.base, lines.base), ...touchedOn(context.head, lines.head)];
  });

  return (
    context.symbolsInSameOrder &&
    [...new Set([qualifiedName, ...touched])].every((name) =>
      differsOnlyInSpacing(context, name),
    ) &&
    hasSameMembers(context, qualifiedName)
  );
}

interface FileResult {
  changes: SymbolChange[];
  formattingOnly: SymbolChange[];
  unattributed: OrderedUnattributed[];
}

function mapFile(context: FileContext): FileResult {
  const result: FileResult = { changes: [], formattingOnly: [], unattributed: [] };

  for (const { owner, slices } of slicesByOwner(context).values()) {
    if ('reason' in owner) {
      result.unattributed.push(...slices.map((slice) => ({ ...slice, reason: owner.reason })));
    } else {
      const formatting = isFormattingOnly(context, owner.qualifiedName, slices);

      (formatting ? result.formattingOnly : result.changes).push(
        symbolChange(context, owner.qualifiedName, slices),
      );
    }
  }

  const sliced = [...result.changes, ...result.formattingOnly].map(
    (change) => change.symbol.qualifiedName,
  );

  result.changes.push(
    ...linelessSymbols(context, new Set(sliced)).map((name) => symbolChange(context, name, [])),
  );

  return result;
}

const CHANGE_RANK: Readonly<Record<ChangeKind, number>> = {
  [ChangeKind.removed]: 0,
  [ChangeKind.added]: 1,
  [ChangeKind.modified]: 2,
  [ChangeKind.signatureChanged]: 3,
};

function compareChanges(left: SymbolChange, right: SymbolChange): number {
  return (
    compareCodePoints(left.symbol.filePath, right.symbol.filePath) ||
    compareCodePoints(left.symbol.qualifiedName, right.symbol.qualifiedName) ||
    CHANGE_RANK[left.change] - CHANGE_RANK[right.change] ||
    compareCodePoints(left.oldFilePath ?? '', right.oldFilePath ?? '')
  );
}

function compareUnattributed(left: OrderedUnattributed, right: OrderedUnattributed): number {
  return (
    compareCodePoints(left.hunk.filePath, right.hunk.filePath) ||
    left.hunk.newStart - right.hunk.newStart ||
    left.hunk.oldStart - right.hunk.oldStart ||
    compareCodePoints(left.reason, right.reason) ||
    left.hunkIndex - right.hunkIndex ||
    left.sliceIndex - right.sliceIndex
  );
}

const RESOURCE_LINK_READERS: readonly ResourceLinkReader[] = [readAngularResourceLinks];

function isResourceFile(diff: FileDiff): boolean {
  return !isScriptFile(diff.oldPath) && !isScriptFile(diff.newPath);
}

function mapAnyFile(
  diff: FileDiff,
  projects: LoadedProjects,
  resources: ResourceChanges,
): FileResult {
  if (!isResourceFile(diff)) {
    return mapFile(fileContext(diff, projects));
  }

  const unattributed = resources
    .collect(diff)
    .map((slice) => ({ ...slice, reason: UnattributedReason.notInProject }));

  return { changes: [], formattingOnly: [], unattributed };
}

function resourceOwnersOf(
  changes: readonly SymbolChange[],
  resources: ResourceChanges,
): MapHunksToSymbolsResult['resourceOwners'] {
  return changes
    .filter((change) => isResourceRole(change.kind))
    .map((change) => ({ symbol: change.symbol, usedBy: resources.usedBy(change.symbol) }));
}

/**
 * Attributes every changed line of every hunk to the symbol that owns it,
 * slicing hunks that span several symbols, and classifies each symbol's
 * change. Lines no symbol owns are returned with a reason, never dropped. A
 * symbol that differs between the two sides but owns no changed line is a
 * change with a line and no hunks; the untouched members of a renamed class or
 * namespace are left out.
 * Yields between files; rejects with the signal's reason once
 * `signal` is aborted.
 */
export async function mapHunksToSymbols(
  options: MapHunksToSymbolsOptions,
): Promise<MapHunksToSymbolsResult> {
  const { projects, files, signal } = options;
  const all: FileResult = { changes: [], formattingOnly: [], unattributed: [] };

  signal?.throwIfAborted();

  const { sides, warnings } = await readResourceSides(projects, files, {
    readers: RESOURCE_LINK_READERS,
    ...(signal !== undefined ? { signal } : {}),
  });
  const resources = new ResourceChanges(sides);

  for (const diff of files) {
    await nextTurn();
    signal?.throwIfAborted();

    const result = mapAnyFile(diff, projects, resources);

    all.changes.push(...result.changes);
    all.formattingOnly.push(...result.formattingOnly);
    all.unattributed.push(...result.unattributed);
  }

  const changes = [...all.changes, ...resources.changes()].sort(compareChanges);

  return {
    changes,
    formattingOnly: all.formattingOnly.sort(compareChanges),
    unattributedHunks: all.unattributed
      .sort(compareUnattributed)
      .map(({ hunk, reason }) => ({ hunk, reason })),
    resourceOwners: resourceOwnersOf(changes, resources),
    linkedResources: { base: linkedResources(sides.base), head: linkedResources(sides.head) },
    warnings: [...warnings, ...mixedRenameWarnings(files, sides)].sort(compareCodePoints),
  };
}
