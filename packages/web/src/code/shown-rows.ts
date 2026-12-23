import type { CodeFile } from '../model/code-files.js';
import type { CodePart } from '../model/code-parts.js';
import { isInFile, type CodeSpot } from '../model/code-spots.js';
import type { Connection } from '../model/connections.js';
import type { GapMark } from '../model/gap-marks.js';
import { rowsOwnedBy, type LineOwner } from '../model/line-owners.js';
import { placeMarks, type PlaceMark } from '../model/place-marks.js';
import type { Review } from '../model/review.js';
import { isInRun, mergeRuns, rowsInRun, rowsInRuns, type RowRun } from '../model/row-runs.js';

export interface OpenedPart extends CodePart {
  /** Whose changed lines are its own; absent for unchanged code. */
  owner?: LineOwner;
  /** Of the whole file. */
  gaps: readonly GapMark[];
  /** Of the link that the code was opened for. */
  link?: OpenedLink;
}

interface OpenedLink {
  connection: Connection;
  /** Its places in this file. */
  marks: readonly PlaceMark[];
}

export function openedParts(
  parts: readonly CodePart[],
  { gapsIn }: Pick<Review['details'], 'gapsIn'>,
  owner?: LineOwner,
): OpenedPart[] {
  return parts.map((part) => ({
    ...part,
    ...(owner === undefined ? {} : { owner }),
    gaps: gapsIn(part.file),
  }));
}

export function withLink(parts: readonly OpenedPart[], connection: Connection): OpenedPart[] {
  return parts.map((part) => ({
    ...part,
    link: { connection, marks: placeMarks(connection.places, part.file) },
  }));
}

/** The rows of each file that the reviewer opened more of. */
export type ShownRows = ReadonlyMap<CodeFile, readonly RowRun[]>;

/** Without rows, the file shows again what it did at first. */
export function withRows(shown: ShownRows, file: CodeFile, rows?: readonly RowRun[]): ShownRows {
  const others = [...shown].filter(([shownFile]) => shownFile !== file);

  return new Map(rows === undefined ? others : [...others, [file, rows]]);
}

/** What the buttons of a run of hidden rows show. */
export interface MoreRows {
  /** The rows that go on from the code above it. */
  after?: RowRun;
  /** The rows that lead up to the code below it. */
  before?: RowRun;
  all: RowRun;
}

/** Code up to this many rows is never folded, and longer code with nothing to keep shows this many. */
const SHORT_CODE = 80;
const KEPT_NEARBY = 5;
const LEAST_FOLDED = 10;
const NEVER_HIDDEN = 3;
const FIRST_ROWS = 1_000;
const ROWS_PER_STEP = 20;
const ROWS_PER_PRESS = 10_000;

function firstOf(runs: readonly RowRun[], count: number): RowRun[] {
  let left = count;

  return runs.flatMap((run) => {
    const taken = Math.min(left, rowsInRun(run));

    left -= taken;

    return taken === 0 ? [] : [{ first: run.first, last: run.first + taken - 1 }];
  });
}

function runsLeft(shown: readonly RowRun[], whole: RowRun): RowRun[] {
  const starts = [whole.first, ...shown.map(({ last }) => last + 1)];
  const ends = [...shown.map(({ first }) => first - 1), whole.last];

  return starts.flatMap((first, index) => {
    const last = ends[index] ?? whole.last;

    return last < first ? [] : [{ first, last }];
  });
}

function withoutSmallOpenings(shown: readonly RowRun[], whole: RowRun, least: number): RowRun[] {
  const small = runsLeft(shown, whole).filter((run) => rowsInRun(run) < least);

  return mergeRuns([...shown, ...small]);
}

function nearby(row: number, whole: RowRun): RowRun {
  return {
    first: Math.max(whole.first, row - KEPT_NEARBY),
    last: Math.min(whole.last, row + KEPT_NEARBY),
  };
}

function folded(run: RowRun, keptRows: readonly number[]): RowRun[] {
  const kept = keptRows.filter((row) => isInRun(row, run));
  const near = [run.first - 1, ...kept, run.last + 1].map((row) => nearby(row, run));

  return withoutSmallOpenings(mergeRuns(near), run, LEAST_FOLDED);
}

function rowsToKeep({ file, owner, gaps, link }: OpenedPart): number[] {
  const own = owner === undefined ? [] : rowsOwnedBy(owner, file.rows);

  return [...own, ...[...gaps, ...(link?.marks ?? [])].map(({ row }) => row)];
}

function wholeOf(rowCount: number): RowRun {
  return { first: 0, last: rowCount - 1 };
}

export function hiddenRuns(shown: readonly RowRun[], rowCount: number): RowRun[] {
  return runsLeft(shown, wholeOf(rowCount));
}

export function showRows(
  shown: readonly RowRun[],
  more: readonly RowRun[],
  rowCount: number,
): RowRun[] {
  return withoutSmallOpenings(mergeRuns([...shown, ...more]), wholeOf(rowCount), NEVER_HIDDEN + 1);
}

/** Around where the place starts and ends, or only its start when it stands for a whole template. */
function rowsAround(spot: CodeSpot | undefined, file: CodeFile): RowRun[] {
  if (spot === undefined || !isInFile(spot, file)) {
    return [];
  }

  const { side, start, end, isExact } = spot;

  return (isExact ? [start, end] : [start]).flatMap(({ line }) => {
    const row = file.rowAt(side, line);

    return row === undefined ? [] : [nearby(row, wholeOf(file.rows.length))];
  });
}

/** What is shown of a file before the reviewer opens more of it, always with each place it was opened for. */
export function firstRows(part: OpenedPart, spot?: CodeSpot): RowRun[] {
  const { file, runs, link } = part;
  const rowCount = file.rows.length;
  const kept = rowsToKeep(part).filter((row) => runs.some((run) => isInRun(row, run)));
  const count = rowsInRuns(runs);
  const inShort = count <= SHORT_CODE ? runs : firstOf(runs, SHORT_CODE);
  const first =
    count <= SHORT_CODE || kept.length === 0 ? inShort : runs.flatMap((run) => folded(run, kept));

  const closed = showRows(first, [], rowCount);

  const spots = [spot, ...(link?.marks ?? []).map(({ place }) => place.spot)];

  return showRows(
    firstOf(closed, FIRST_ROWS),
    spots.flatMap((opened) => rowsAround(opened, file)),
    rowCount,
  );
}

export function moreRows(hidden: RowRun, rowCount: number): MoreRows {
  const { first, last } = hidden;
  const isAtStart = first === 0 && last < rowCount - 1;
  const isAtEnd = last === rowCount - 1;
  const fromAbove = (count: number): RowRun => ({ first, last: Math.min(last, first + count - 1) });
  const fromBelow = (count: number): RowRun => ({ first: Math.max(first, last - count + 1), last });
  const all = isAtStart ? fromBelow(ROWS_PER_PRESS) : fromAbove(ROWS_PER_PRESS);

  return rowsInRun(hidden) <= ROWS_PER_STEP + NEVER_HIDDEN
    ? { all }
    : {
        ...(isAtStart ? {} : { after: fromAbove(ROWS_PER_STEP) }),
        ...(isAtEnd ? {} : { before: fromBelow(ROWS_PER_STEP) }),
        all,
      };
}

export function wholeFile(shown: readonly RowRun[], rowCount: number): RowRun[] {
  return showRows(shown, firstOf(hiddenRuns(shown, rowCount), ROWS_PER_PRESS), rowCount);
}
