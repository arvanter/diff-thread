import {
  FileDiffStatus,
  Side,
  type FileCode,
  type LeftOutReason,
  type ReviewPackage,
  type SetAsideFile,
  type SideCode,
} from '@diffthread/core/types';
import { rowsOfBoth, rowsOfHunks, type CodeRow, type SideText } from './code-rows.js';
import { lookupBy } from './collections.js';
import { LimitKind, type FileLimit } from './file-limits.js';
import { linesOf, type TextLine } from './line-ends.js';
import { ownedHunks, type OwnedHunk } from './line-owners.js';
import { fileKey, type RepoFile } from './repo-files.js';
import type { Review } from './review.js';
import { SetAsideKind } from './set-aside.js';

export interface CodeFile extends RepoFile {
  /** Its path in the old code, only when it was renamed. */
  oldFilePath?: string;
  /** Both sides in one list, each changed line where it was removed or added. */
  rows: readonly CodeRow[];
  /** Empty when `rows` is the whole file, with every changed line marked. */
  limits: readonly FileLimit[];
  /** Whether there can be lines after the last row that the package doesn't hold. */
  mayGoOn: boolean;
  /** The index in `rows` of a line, by its number on one side. */
  rowAt: (side: Side, line: number) => number | undefined;
}

/** Each file is worked out when it is first asked for. */
export interface CodeFiles {
  /** By its path on one side: a renamed file has its old path in the old code. */
  at: (file: RepoFile, side: Side) => CodeFile | undefined;
  /** By the path the change lists it under: its new one, or its old one when it was deleted. */
  listedAs: (file: RepoFile) => CodeFile | undefined;
}

interface KnownCode {
  source: FileCode | undefined;
  hunks: readonly OwnedHunk[];
  /** Its own entries in the package's list of set-aside files. */
  diffs: readonly SetAsideFile[];
}

type RowsAndLimits = Pick<CodeFile, 'rows' | 'limits'>;

function reasonOf(content: SideCode | SetAsideFile | undefined): LeftOutReason | undefined {
  return content !== undefined && 'leftOut' in content ? content.leftOut : undefined;
}

function leftOutOf({ source, diffs }: KnownCode): FileLimit[] {
  const found = [
    { kind: LimitKind.oldText, reason: reasonOf(source?.base) },
    { kind: LimitKind.newText, reason: reasonOf(source?.head) },
    ...diffs.map((diff) => ({ kind: LimitKind.changedLines, reason: reasonOf(diff) })),
  ];

  return found.flatMap(({ kind, reason }) => (reason === undefined ? [] : [{ kind, reason }]));
}

function linesIn(code: SideCode | undefined): TextLine[] {
  return code !== undefined && 'text' in code ? linesOf(code.text) : [];
}

function oneTextOf({ base, head }: FileCode): SideText | undefined {
  if (head !== undefined && 'text' in head) {
    return { side: Side.head, lines: linesIn(head) };
  }

  return base !== undefined && 'text' in base
    ? { side: Side.base, lines: linesIn(base) }
    : undefined;
}

/**
 * As a file is that one side doesn't have, unless its lines were left out. In a hunk of its own, a
 * line at the top of any other file looks the same, so only the hunks of a whole diff say it.
 */
function isWholeInDiff({ hunks, diffs }: KnownCode): boolean {
  const inWholeDiff = hunks.filter(({ owner }) => owner === SetAsideKind.notInProject);
  const isAll = (status: FileDiffStatus, start: 'oldStart' | 'newStart'): boolean =>
    inWholeDiff.some(({ hunk }) => hunk[start] === 0) ||
    diffs.some((diff) => diff.status === status);

  return (
    diffs.every((diff) => 'hunks' in diff) &&
    (isAll(FileDiffStatus.added, 'oldStart') || isAll(FileDiffStatus.deleted, 'newStart'))
  );
}

function rowsAndLimits(code: KnownCode): RowsAndLimits {
  const { source, hunks } = code;
  const limits = leftOutOf(code);

  if (source === undefined) {
    return {
      rows: rowsOfHunks(hunks),
      limits: limits.length === 0 && !isWholeInDiff(code) ? [{ kind: LimitKind.onlyDiff }] : limits,
    };
  }

  const texts = { base: linesIn(source.base), head: linesIn(source.head) };
  const rows = limits.length === 0 ? rowsOfBoth(texts, hunks) : undefined;

  return rows === undefined
    ? {
        rows: rowsOfHunks(hunks, oneTextOf(source)),
        limits: limits.length === 0 ? [{ kind: LimitKind.mismatch }] : limits,
      }
    : { rows, limits };
}

function isEndKnown(code: KnownCode): boolean {
  const { source, hunks } = code;
  const isLastLineIn = hunks.some(({ hunk }) => hunk.oldNoNewlineAtEnd || hunk.newNoNewlineAtEnd);

  return (
    isLastLineIn || isWholeInDiff(code) || (source !== undefined && oneTextOf(source) !== undefined)
  );
}

function rowFinder(rows: readonly CodeRow[]): CodeFile['rowAt'] {
  const indexes = { base: new Map<number, number>(), head: new Map<number, number>() };

  rows.forEach((row, index) => {
    for (const side of Object.values(Side)) {
      const line = row[side];

      if (line !== undefined) {
        indexes[side].set(line, index);
      }
    }
  });

  return (side, line) => indexes[side].get(line);
}

function codeFileOf({ repoId, filePath }: RepoFile, code: KnownCode): CodeFile {
  const { rows, limits } = rowsAndLimits(code);
  const oldFilePath = code.source?.base?.filePath ?? code.diffs[0]?.oldFilePath;

  return {
    repoId,
    filePath,
    ...(oldFilePath === undefined || oldFilePath === filePath ? {} : { oldFilePath }),
    rows,
    limits,
    mayGoOn: !isEndKnown(code),
    rowAt: rowFinder(rows),
  };
}

function fileOn({ repoId, base, head }: FileCode, side: Side): RepoFile[] {
  const code = side === Side.base ? base : head;

  return code === undefined ? [] : [{ repoId, filePath: code.filePath }];
}

export function codeFiles(
  reviewPackage: ReviewPackage,
  parts: Pick<Review, 'stories' | 'unplaced'>,
): CodeFiles {
  const { sources, setAside } = reviewPackage;
  const hunksOf = lookupBy(ownedHunks(reviewPackage, parts), ({ hunk }) => fileKey(hunk));
  const diffsOf = lookupBy(setAside, fileKey);
  const sourcesOn = (side: Side): ReadonlyMap<string, FileCode> =>
    new Map(
      sources.flatMap((source) => fileOn(source, side).map((file) => [fileKey(file), source])),
    );
  const sourceAt = { base: sourcesOn(Side.base), head: sourcesOn(Side.head) };
  const found = new Map<string, CodeFile | undefined>();

  const workOut = (file: RepoFile): CodeFile | undefined => {
    const key = fileKey(file);
    const old = sourceAt.base.get(key);
    const source = sourceAt.head.get(key) ?? (old?.head === undefined ? old : undefined);
    const code = { source, hunks: hunksOf(key), diffs: diffsOf(key) };
    const isKnown = source !== undefined || code.hunks.length > 0 || code.diffs.length > 0;

    return isKnown ? codeFileOf(file, code) : undefined;
  };

  const listedAs: CodeFiles['listedAs'] = (file) => {
    const key = fileKey(file);

    if (!found.has(key)) {
      found.set(key, workOut(file));
    }

    return found.get(key);
  };

  return {
    listedAs,
    at: (file, side) => {
      const source = sourceAt[side].get(fileKey(file));

      return source && listedAs({ ...file, filePath: source.head?.filePath ?? file.filePath });
    },
  };
}
