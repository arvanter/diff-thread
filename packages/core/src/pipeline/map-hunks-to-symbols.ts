import type { ts } from 'ts-morph';
import type {
  ChangeKind,
  DiffHunk,
  FileDiff,
  SymbolChange,
  SymbolChangeVariant,
} from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import {
  changedLineNumbers,
  ownerOfLine,
  sliceHunk,
  symbolsTouchingLine,
  type HunkOwners,
  type LineOwner,
} from './hunk-slices.js';
import type { LoadedProjects, LoadedSide } from './load-projects.js';
import { nextTurn } from './next-turn.js';
import { fileTokens, ownTokens, type Token } from './own-tokens.js';
import { signatureText } from './signature-text.js';
import { indexSymbols, projectSourceFile, type SymbolEntry } from './symbol-index.js';

export interface MapHunksToSymbolsOptions {
  projects: LoadedProjects;
  files: FileDiff[];
  signal?: AbortSignal;
}

export type UnattributedReason = 'not-in-project' | 'outside-declarations';

export interface UnattributedHunk {
  /** A diff hunk, or the slice of one that no symbol owns. */
  hunk: DiffHunk;
  reason: UnattributedReason;
}

export interface MapHunksToSymbolsResult {
  /** Sorted by file path, then qualified name, by code point; then removed, added, modified, signature-changed; then old file path. */
  changes: SymbolChange[];
  /** Symbols whose own tokens are unchanged: only whitespace or line breaks moved. Sorted as `changes`. */
  formattingOnly: SymbolChange[];
  /** Sorted by file path, then new start, then old start, then reason. */
  unattributedHunks: UnattributedHunk[];
}

interface ParsedSide {
  file: ts.SourceFile | undefined;
  entries: SymbolEntry[];
  entry: (qualifiedName: string) => SymbolEntry | undefined;
  ownTokensKey: (qualifiedName: string) => string;
}

interface FileContext {
  diff: FileDiff;
  path: string;
  base: ParsedSide;
  head: ParsedSide;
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

type Owner = LineOwner | { reason: 'not-in-project' };

interface OwnedSlices {
  owner: Owner;
  slices: OwnedSlice[];
}

function parsedSide(side: LoadedSide, path: string, present: boolean): ParsedSide {
  const file = present ? projectSourceFile(side, path) : undefined;
  const entries = file === undefined ? [] : indexSymbols(file);
  const byName = new Map(entries.map((entry) => [entry.qualifiedName, entry]));
  const ownTokensByName = new Map<string, string>();
  let tokens: Token[] | undefined;

  return {
    file,
    entries,
    entry: (qualifiedName) => byName.get(qualifiedName),
    ownTokensKey: (qualifiedName) => {
      const cached = ownTokensByName.get(qualifiedName);

      if (cached !== undefined) {
        return cached;
      }

      const entry = byName.get(qualifiedName);

      tokens ??= file === undefined ? [] : fileTokens(file);

      const key = JSON.stringify(entry === undefined ? null : ownTokens(tokens, entry, entries));

      ownTokensByName.set(qualifiedName, key);

      return key;
    },
  };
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
  const base = parsedSide(projects.base, diff.oldPath, diff.status !== 'added');
  const head = parsedSide(projects.head, diff.newPath, diff.status !== 'deleted');

  return {
    diff,
    path: diff.status === 'deleted' ? diff.oldPath : diff.newPath,
    base,
    head,
    symbolsInSameOrder: symbolsInSameOrder(base, head),
  };
}

function ownerOf(side: ParsedSide, line: number): Owner {
  return side.file === undefined
    ? { reason: 'not-in-project' }
    : ownerOfLine(side.file, side.entries, line);
}

function keyOf(owner: Owner): string {
  return 'reason' in owner ? `reason:${owner.reason}` : `symbol:${owner.qualifiedName}`;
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
      ? { change: 'modified', signature: '' }
      : { change: 'added', signatureAfter: signatureText(head) };
  }

  if (head === undefined) {
    return { change: 'removed', signatureBefore: signatureText(base) };
  }

  const signatureBefore = signatureText(base);
  const signatureAfter = signatureText(head);

  return signatureBefore === signatureAfter
    ? { change: 'modified', signature: signatureAfter }
    : { change: 'signature-changed', signatureBefore, signatureAfter };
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
    kind: (head ?? base)?.kind ?? 'module',
    hunks: slices.map((slice) => slice.hunk),
    ...(diff.oldPath !== path ? { oldFilePath: diff.oldPath } : {}),
    ...changeOf(base, head),
  };
}

function sameOwnTokens(context: FileContext, qualifiedName: string): boolean {
  return context.base.ownTokensKey(qualifiedName) === context.head.ownTokensKey(qualifiedName);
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
    [...new Set([qualifiedName, ...touched])].every((name) => sameOwnTokens(context, name))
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

  return result;
}

const CHANGE_RANK: Readonly<Record<ChangeKind, number>> = {
  removed: 0,
  added: 1,
  modified: 2,
  'signature-changed': 3,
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

/**
 * Attributes every changed line of every hunk to the symbol that owns it,
 * slicing hunks that span several symbols, and classifies each symbol's
 * change. Lines no symbol owns are returned with a reason, never dropped.
 * Yields between files; rejects with the signal's reason once
 * `signal` is aborted.
 */
export async function mapHunksToSymbols(
  options: MapHunksToSymbolsOptions,
): Promise<MapHunksToSymbolsResult> {
  const changes: SymbolChange[] = [];
  const formattingOnly: SymbolChange[] = [];
  const unattributed: OrderedUnattributed[] = [];

  options.signal?.throwIfAborted();

  for (const [index, diff] of options.files.entries()) {
    if (index > 0) {
      await nextTurn();
      options.signal?.throwIfAborted();
    }

    const result = mapFile(fileContext(diff, options.projects));

    changes.push(...result.changes);
    formattingOnly.push(...result.formattingOnly);
    unattributed.push(...result.unattributed);
  }

  return {
    changes: changes.sort(compareChanges),
    formattingOnly: formattingOnly.sort(compareChanges),
    unattributedHunks: unattributed
      .sort(compareUnattributed)
      .map(({ hunk, reason }) => ({ hunk, reason })),
  };
}
