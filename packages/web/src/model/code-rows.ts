import { DiffLineMarker, Side } from '@diffthread/core/types';
import { uniqueBy } from './collections.js';
import { LineEnd, endsBefore, linesOfHunk, type TextLine } from './line-ends.js';
import type { LineOwner, OwnedHunk } from './line-owners.js';

export interface CodeRow {
  /** Its number on each side that is known to have it. */
  base?: number;
  head?: number;
  /** With a carriage return at its end only where not every line of the file has one. */
  text: string;
  /** Only for a changed line. */
  owner?: LineOwner;
  /** Where a changed line has no line break, or only its line break changed. */
  end?: { now: LineEnd; before?: LineEnd };
  /** How many lines before it are not in the package. */
  skipped?: number;
}

type SideTexts = Readonly<Record<Side, readonly TextLine[]>>;

export interface SideText {
  side: Side;
  lines: readonly TextLine[];
}

interface Draft {
  base?: number;
  head?: number;
  line: TextLine;
  owner?: LineOwner;
  skipped?: number;
  /** How far each side has come with this line, as far as that is known. */
  at: Readonly<Record<Side, number>>;
}

function endsBeforeIn(drafts: readonly Draft[]): ReadonlyMap<Draft, LineEnd> {
  const found = new Map<Draft, LineEnd>();
  let removed: Draft[] = [];
  let added: Draft[] = [];

  const finishChange = (): void => {
    const lines = (part: readonly Draft[]): TextLine[] => part.map(({ line }) => line);

    endsBefore(lines(removed), lines(added)).forEach((end, index) => {
      const draft = added[index];

      if (end !== undefined && draft !== undefined) {
        found.set(draft, end);
      }
    });
    removed = [];
    added = [];
  };

  for (const draft of drafts) {
    if (draft.owner === undefined || draft.skipped !== undefined) {
      finishChange();
    }

    if (draft.owner !== undefined) {
      (draft.head === undefined ? removed : added).push(draft);
    }
  }

  finishChange();

  return found;
}

function rowsOf(drafts: readonly Draft[]): CodeRow[] {
  const isWindowsFile = drafts.every(({ line }) => line.end !== LineEnd.unix);
  const endBefore = endsBeforeIn(drafts);

  return drafts.map((draft) => {
    const { at: _, line, ...row } = draft;
    const before = endBefore.get(draft);
    const isEndTold =
      before !== undefined || (row.owner !== undefined && line.end === LineEnd.none);

    return {
      ...row,
      text: line.end === LineEnd.windows && !isWindowsFile ? `${line.text}\r` : line.text,
      ...(isEndTold ? { end: { now: line.end, ...(before === undefined ? {} : { before }) } } : {}),
    };
  });
}

function draftsOf({ hunk, owner }: OwnedHunk): Draft[] {
  const { oldStart, oldLines, newStart, newLines } = hunk;
  let base = oldLines === 0 ? oldStart : oldStart - 1;
  let head = newLines === 0 ? newStart : newStart - 1;

  return linesOfHunk(hunk).map((line, index) => {
    const marker = hunk.lines[index]?.slice(0, 1);
    const isOnBase = marker !== DiffLineMarker.added;
    const isOnHead = marker !== DiffLineMarker.removed;

    base += isOnBase ? 1 : 0;
    head += isOnHead ? 1 : 0;

    return {
      ...(isOnBase ? { base } : {}),
      ...(isOnHead ? { head } : {}),
      line,
      ...(isOnBase && isOnHead ? {} : { owner }),
      at: { base, head },
    };
  });
}

/** A line that several hunks show is the first one's. */
function linesInHunks(hunks: readonly OwnedHunk[]): Draft[] {
  return uniqueBy(hunks.flatMap(draftsOf), ({ base, head }) => `${String(base)} ${String(head)}`);
}

/** Some checkouts write every line with a carriage return that the change itself doesn't have. */
function asInChange({ side, lines }: SideText, inHunks: readonly Draft[]): readonly TextLine[] {
  const isConverted = inHunks.some((draft) => {
    const onDisk = lines[(draft[side] ?? 0) - 1];

    return onDisk?.end === LineEnd.windows && draft.line.end === LineEnd.unix;
  });

  return isConverted
    ? lines.map((line) => (line.end === LineEnd.windows ? { ...line, end: LineEnd.unix } : line))
    : lines;
}

function isPastTheEnd({ base = 0, head = 0 }: Draft, texts: SideTexts): boolean {
  return base > texts.base.length || head > texts.head.length;
}

function unchangedLine({ base, head }: SideTexts, at: Draft['at']): Draft | undefined {
  const line = head[at.head - 1];

  return line !== undefined && line.text === base[at.base - 1]?.text
    ? { ...at, line, at }
    : undefined;
}

/** Undefined when the changed lines are not all that the two texts differ in. */
export function rowsOfBoth(onDisk: SideTexts, hunks: readonly OwnedHunk[]): CodeRow[] | undefined {
  const inHunks = linesInHunks(hunks);
  const changed = inHunks.filter(({ owner }) => owner !== undefined);
  const texts = {
    base: asInChange({ side: Side.base, lines: onDisk.base }, inHunks),
    head: asInChange({ side: Side.head, lines: onDisk.head }, inHunks),
  };
  const removed = new Map(changed.map((draft) => [draft.base, draft]));
  const added = new Map(changed.map((draft) => [draft.head, draft]));
  const drafts: Draft[] = [];
  let base = 0;
  let head = 0;

  if (changed.some((draft) => isPastTheEnd(draft, texts))) {
    return undefined;
  }

  while (base < texts.base.length || head < texts.head.length) {
    const next = { base: base + 1, head: head + 1 };
    const draft = removed.get(next.base) ?? added.get(next.head) ?? unchangedLine(texts, next);

    if (draft === undefined) {
      return undefined;
    }

    drafts.push(draft);
    base = draft.base ?? base;
    head = draft.head ?? head;
  }

  return rowsOf(drafts);
}

const NO_TEXT: SideText = { side: Side.head, lines: [] };

/** The lines that the hunks hold, between those of one whole text where there is one. */
export function rowsOfHunks(hunks: readonly OwnedHunk[], text: SideText = NO_TEXT): CodeRow[] {
  const { side } = text;
  const other = side === Side.head ? Side.base : Side.head;
  const inHunks = linesInHunks(hunks);
  const listed = new Set(inHunks.map((draft) => draft[side]));
  const rest = asInChange(text, inHunks)
    .map((line, index): Draft => {
      const number = index + 1;

      return { [side]: number, line, at: { base: 0, head: 0, [side]: number } };
    })
    .filter((draft) => !listed.has(draft[side]));
  const drafts = [...inHunks, ...rest].sort(
    (left, right) => left.at[side] - right.at[side] || left.at[other] - right.at[other],
  );

  return rowsOf(
    drafts.map((draft, index) => {
      const before = drafts[index - 1]?.at[side] ?? 0;
      const skipped = draft.at[side] - before - (draft[side] === undefined ? 0 : 1);

      return skipped > 0 ? { ...draft, skipped } : draft;
    }),
  );
}
