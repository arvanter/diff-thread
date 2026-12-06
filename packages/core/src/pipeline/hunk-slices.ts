import type { ts } from 'ts-morph';
import type { DiffHunk } from '../types/index.js';
import { lineRange, overlapsAny, smallestContaining } from './line-span.js';
import { Side } from './side.js';
import { MODULE_SYMBOL, type SymbolEntry } from './symbol-index.js';
import { UnattributedReason } from './unattributed-reason.js';

const LineSide = { old: 'old', new: 'new' } as const;

type LineSide = (typeof LineSide)[keyof typeof LineSide];

export type LineOwner =
  { qualifiedName: string } | { reason: typeof UnattributedReason.outsideDeclarations };

export interface HunkOwners {
  changed: (side: Side, line: number) => string;
  context: (oldLine: number, newLine: number) => string | undefined;
}

export interface HunkSlice {
  owner: string;
  hunk: DiffHunk;
}

interface NumberedLine {
  text: string;
  oldLine: number | undefined;
  newLine: number | undefined;
  oldBefore: number;
  newBefore: number;
  owner: string | undefined;
}

const OUTSIDE: LineOwner = { reason: UnattributedReason.outsideDeclarations };

export function ownerOfLine(
  file: ts.SourceFile,
  entries: readonly SymbolEntry[],
  line: number,
): LineOwner {
  const range = lineRange(file, line);

  if (range === undefined) {
    return OUTSIDE;
  }

  const containing = smallestContaining(entries, range);

  if (containing !== undefined) {
    return { qualifiedName: containing.qualifiedName };
  }

  return overlapsAny(entries, range) ? { qualifiedName: MODULE_SYMBOL } : OUTSIDE;
}

type PositionedLine = Omit<NumberedLine, 'owner'>;

function positionLines(hunk: DiffHunk): PositionedLine[] {
  let oldCursor = hunk.oldLines === 0 ? hunk.oldStart + 1 : hunk.oldStart;
  let newCursor = hunk.newLines === 0 ? hunk.newStart + 1 : hunk.newStart;

  return hunk.lines.map((text) => {
    const marker = text[0];
    const oldLine = marker === '+' ? undefined : oldCursor;
    const newLine = marker === '-' ? undefined : newCursor;
    const positioned = {
      text,
      oldLine,
      newLine,
      oldBefore: oldCursor - 1,
      newBefore: newCursor - 1,
    };

    oldCursor += oldLine === undefined ? 0 : 1;
    newCursor += newLine === undefined ? 0 : 1;

    return positioned;
  });
}

function changedOwner(line: PositionedLine, owners: HunkOwners): string | undefined {
  if (line.text.startsWith('-') && line.oldLine !== undefined) {
    return owners.changed(Side.base, line.oldLine);
  }

  return line.text.startsWith('+') && line.newLine !== undefined
    ? owners.changed(Side.head, line.newLine)
    : undefined;
}

function numberLines(hunk: DiffHunk, owners: HunkOwners): NumberedLine[] {
  return positionLines(hunk).map((line) => ({ ...line, owner: changedOwner(line, owners) }));
}

function contextOwner(line: NumberedLine, owners: HunkOwners): string | undefined {
  return line.oldLine === undefined || line.newLine === undefined
    ? undefined
    : owners.context(line.oldLine, line.newLine);
}

function assignGap(
  gap: NumberedLine[],
  [before, after]: [string, string],
  owners: HunkOwners,
): void {
  for (const line of gap) {
    if (before !== after && contextOwner(line, owners) !== before) {
      break;
    }

    line.owner = before;
  }

  for (const line of [...gap].reverse()) {
    if (line.owner !== undefined || contextOwner(line, owners) !== after) {
      break;
    }

    line.owner = after;
  }
}

function assignContext(lines: NumberedLine[], owners: HunkOwners): void {
  const changed = lines.filter((line) => line.owner !== undefined);
  const first = changed[0];
  const last = changed[changed.length - 1];

  if (first === undefined || last === undefined) {
    return;
  }

  lines.slice(0, lines.indexOf(first)).forEach((line) => (line.owner = first.owner));
  lines.slice(lines.indexOf(last) + 1).forEach((line) => (line.owner = last.owner));

  changed.forEach((line, position) => {
    const next = changed[position + 1];

    if (next !== undefined) {
      const gap = lines.slice(lines.indexOf(line) + 1, lines.indexOf(next));

      assignGap(gap, [line.owner ?? '', next.owner ?? ''], owners);
    }
  });
}

function groupByOwner(lines: NumberedLine[]): { owner: string; lines: NumberedLine[] }[] {
  const groups: { owner: string; lines: NumberedLine[] }[] = [];

  for (const line of lines) {
    const current = groups[groups.length - 1];

    if (line.owner === undefined) {
      continue;
    }

    if (current?.owner === line.owner) {
      current.lines.push(line);
    } else {
      groups.push({ owner: line.owner, lines: [line] });
    }
  }

  return groups;
}

interface SideEnds {
  lastOld: NumberedLine | undefined;
  lastNew: NumberedLine | undefined;
}

function sideEnds(lines: NumberedLine[]): SideEnds {
  return {
    lastOld: lines.filter((line) => line.oldLine !== undefined).pop(),
    lastNew: lines.filter((line) => line.newLine !== undefined).pop(),
  };
}

function startOn(group: NumberedLine[], side: LineSide): number {
  const [first] = group;
  const firstOnSide = group.find((line) => line[`${side}Line`] !== undefined);

  return firstOnSide?.[`${side}Line`] ?? first?.[`${side}Before`] ?? 0;
}

function holds(group: NumberedLine[], line: NumberedLine | undefined): boolean {
  return line !== undefined && group.includes(line);
}

function sliceOf(group: NumberedLine[], hunk: DiffHunk, ends: SideEnds): DiffHunk {
  return {
    ...hunk,
    oldStart: startOn(group, LineSide.old),
    oldLines: group.filter((line) => line.oldLine !== undefined).length,
    newStart: startOn(group, LineSide.new),
    newLines: group.filter((line) => line.newLine !== undefined).length,
    lines: group.map((line) => line.text),
    oldNoNewlineAtEnd: hunk.oldNoNewlineAtEnd && holds(group, ends.lastOld),
    newNoNewlineAtEnd: hunk.newNoNewlineAtEnd && holds(group, ends.lastNew),
  };
}

export function sliceHunk(hunk: DiffHunk, owners: HunkOwners): HunkSlice[] {
  const lines = numberLines(hunk, owners);
  const changedOwners = lines.flatMap((line) => (line.owner === undefined ? [] : [line.owner]));
  const [single] = changedOwners;

  if (changedOwners.every((owner) => owner === single)) {
    return single === undefined ? [] : [{ owner: single, hunk }];
  }

  assignContext(lines, owners);

  const ends = sideEnds(lines);

  return groupByOwner(lines).map((group) => ({
    owner: group.owner,
    hunk: sliceOf(group.lines, hunk, ends),
  }));
}

export function symbolsTouchingLine(
  file: ts.SourceFile,
  entries: readonly SymbolEntry[],
  line: number,
): SymbolEntry[] {
  const range = lineRange(file, line);

  if (range === undefined) {
    return [];
  }

  return entries.filter((entry) =>
    entry.spans.some(
      (span) =>
        (span.start < range.end && range.start < span.end) ||
        (span.start <= range.start && range.end <= span.end),
    ),
  );
}

export function changedLineNumbers(hunk: DiffHunk): { base: number[]; head: number[] } {
  const lines = positionLines(hunk);

  return {
    base: lines.flatMap((line) =>
      line.text.startsWith('-') && line.oldLine !== undefined ? [line.oldLine] : [],
    ),
    head: lines.flatMap((line) =>
      line.text.startsWith('+') && line.newLine !== undefined ? [line.newLine] : [],
    ),
  };
}
