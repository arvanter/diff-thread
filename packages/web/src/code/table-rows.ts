import { Side } from '@diffthread/core/types';
import type { CodeFile } from '../model/code-files.js';
import type { CodeRow } from '../model/code-rows.js';
import { lookupBy, uniqueBy } from '../model/collections.js';
import { areChangesKnown } from '../model/file-limits.js';
import type { GapMark } from '../model/gap-marks.js';
import type { LineOwner } from '../model/line-owners.js';
import type { Connection } from '../model/connections.js';
import type { PlaceMark } from '../model/place-marks.js';
import { rowsInRun, type RowRun } from '../model/row-runs.js';
import { hiddenRuns, moreRows, type MoreRows, type OpenedPart } from './shown-rows.js';

export const Columns = {
  one: 'one',
  /** The old code on the left, the new code on the right. */
  two: 'two',
} as const;

export type Columns = (typeof Columns)[keyof typeof Columns];

export const TableRowKind = {
  line: 'line',
  owner: 'owner',
  gap: 'gap',
  place: 'place',
  hidden: 'hidden',
  missing: 'missing',
} as const;

export type TableRowKind = (typeof TableRowKind)[keyof typeof TableRowKind];

/** A line of code, by its index in the file's rows: the same on both sides when it didn't change. */
export interface LineRow {
  kind: typeof TableRowKind.line;
  old?: number;
  now?: number;
}

/** Whose the changed lines below it are, on both sides or on one of two columns. */
export interface OwnerRow {
  kind: typeof TableRowKind.owner;
  owner: LineOwner;
  side?: Side;
}

export interface GapRow {
  kind: typeof TableRowKind.gap;
  mark: GapMark;
}

export interface PlaceRow {
  kind: typeof TableRowKind.place;
  mark: PlaceMark;
  connection: Connection;
}

export interface HiddenRow {
  kind: typeof TableRowKind.hidden;
  run: RowRun;
  more: MoreRows;
  /** How many of them changed; absent when that isn't known. */
  changed?: number;
  /** How many lines between them are not in the package. */
  missing: number;
}

/** Lines that are not in the package; absent `lines` when it isn't known whether there are any. */
export interface MissingRow {
  kind: typeof TableRowKind.missing;
  lines?: number;
}

export type TableRow = LineRow | OwnerRow | GapRow | PlaceRow | HiddenRow | MissingRow;

/** Runs of changed lines without another line between them as one block, every other line as its own. */
function blocksIn({ first, last }: RowRun, rows: readonly CodeRow[]): number[][] {
  const blocks: number[][] = [];

  for (let index = first; index <= last; index += 1) {
    const [row, before] = [rows[index], rows[index - 1]];
    const isChanged = row?.owner !== undefined && row.skipped === undefined;

    if (index > first && isChanged && before?.owner !== undefined) {
      blocks.at(-1)?.push(index);
    } else {
      blocks.push([index]);
    }
  }

  return blocks;
}

function linesIn(run: RowRun): number[][] {
  return Array.from({ length: rowsInRun(run) }, (_, index) => [run.first + index]);
}

/** The first removed line of a block beside its first added one, and so on. */
function besideEachOther(block: readonly number[], rows: readonly CodeRow[]): LineRow[] {
  const old = block.filter((index) => rows[index]?.base !== undefined);
  const now = block.filter((index) => rows[index]?.head !== undefined);

  return Array.from({ length: Math.max(old.length, now.length) }, (_, index) => ({
    kind: TableRowKind.line,
    ...(old[index] === undefined ? {} : { old: old[index] }),
    ...(now[index] === undefined ? {} : { now: now[index] }),
  }));
}

/** Tells for one block after another where the changed lines become someone else's. */
function ownerLabels({
  file: { rows },
  owner: own,
}: OpenedPart): (block: readonly LineRow[]) => (OwnerRow | LineRow)[] {
  const current = { base: own, head: own };
  const kind = TableRowKind.owner;
  const ownersOf = ({ old, now }: LineRow): { side: Side; owner: LineOwner }[] =>
    [
      { side: Side.base, index: old },
      { side: Side.head, index: now },
    ].flatMap(({ side, index }) => {
      const owner = index === undefined ? undefined : rows[index]?.owner;

      return owner === undefined ? [] : [{ side, owner }];
    });

  const changesIn = (line: LineRow): OwnerRow[] => {
    const changes = ownersOf(line).filter(({ side, owner }) => owner !== current[side]);
    const [first, second] = changes;

    for (const { side, owner } of changes) {
      current[side] = owner;
    }

    return first !== undefined && first.owner === second?.owner
      ? [{ kind, owner: first.owner }]
      : changes.map((change) => ({ kind, ...change }));
  };

  return (block) => {
    const owners = uniqueBy(block.flatMap(ownersOf), ({ owner }) => owner);
    const [only] = owners;

    if (only === undefined || owners.length > 1) {
      return block.flatMap((line) => [...changesIn(line), line]);
    }

    const { owner } = only;
    const isTold = current.base === owner && current.head === owner;

    current.base = owner;
    current.head = owner;

    return isTold ? [...block] : [{ kind, owner }, ...block];
  };
}

/** What is below a line: the places of the link that is open, and then the gaps. */
function labelsBelow({ gaps, link }: OpenedPart): (line: LineRow) => (PlaceRow | GapRow)[] {
  const gapsAt = lookupBy(gaps, ({ row }) => row);
  const placesAt = lookupBy(link?.marks ?? [], ({ row }) => row);

  return ({ old, now }) => {
    const rows = uniqueBy([old, now], (index) => index).filter((index) => index !== undefined);

    return [
      ...(link === undefined
        ? []
        : rows.flatMap(placesAt).map((mark) => ({
            kind: TableRowKind.place,
            mark,
            connection: link.connection,
          }))),
      ...rows.flatMap(gapsAt).map((mark) => ({ kind: TableRowKind.gap, mark })),
    ];
  };
}

function shownRows(run: RowRun, part: OpenedPart, columns: Columns): TableRow[] {
  const { rows } = part.file;
  const below = labelsBelow(part);
  const blocks = columns === Columns.one ? linesIn(run) : blocksIn(run, rows);
  let withLabels = ownerLabels(part);

  return blocks.flatMap((block): TableRow[] => {
    const skipped = rows[block[0] ?? run.first]?.skipped;

    if (skipped !== undefined) {
      withLabels = ownerLabels(part);
    }

    const labelled = withLabels(besideEachOther(block, rows)).flatMap((row): TableRow[] =>
      row.kind === TableRowKind.owner ? [row] : [row, ...below(row)],
    );

    return skipped === undefined
      ? labelled
      : [{ kind: TableRowKind.missing, lines: skipped }, ...labelled];
  });
}

function hiddenRow(run: RowRun, { rows, limits }: CodeFile): HiddenRow {
  const hidden = rows.slice(run.first, run.last + 1);

  return {
    kind: TableRowKind.hidden,
    run,
    more: moreRows(run, rows.length),
    ...(areChangesKnown(limits)
      ? { changed: hidden.filter(({ owner }) => owner !== undefined).length }
      : {}),
    missing: hidden.reduce((sum, { skipped = 0 }) => sum + skipped, 0),
  };
}

export function tableRows(
  part: OpenedPart,
  shown: readonly RowRun[],
  columns: Columns,
): TableRow[] {
  const { file } = part;
  const lastRow = file.rows.length - 1;
  const parts = [
    ...shown.map((run) => ({ run, isShown: true })),
    ...hiddenRuns(shown, file.rows.length).map((run) => ({ run, isShown: false })),
  ].sort((left, right) => left.run.first - right.run.first);
  const isEndShown = shown.at(-1)?.last === lastRow;

  return [
    ...parts.flatMap(({ run, isShown }) =>
      isShown ? shownRows(run, part, columns) : [hiddenRow(run, file)],
    ),
    ...(file.mayGoOn && isEndShown ? [{ kind: TableRowKind.missing }] : []),
  ];
}
