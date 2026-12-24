import { Side } from '@diffthread/core/types';
import {
  firstRows,
  hiddenRuns,
  showRows,
  wholeFile,
  type OpenedPart,
} from '../../src/code/shown-rows.js';
import {
  Columns,
  TableRowKind,
  tableRows,
  type LineRow,
  type TableRow,
} from '../../src/code/table-rows.js';
import type { LineOwner } from '../../src/model/line-owners.js';
import type { RowRun } from '../../src/model/row-runs.js';

const FIRST_ROWS = 1_000;

function linesOf(table: readonly TableRow[]): LineRow[] {
  return table.filter((row) => row.kind === TableRowKind.line);
}

function isInOrder(rows: readonly number[]): boolean {
  return rows.every((row, index) => index === 0 || row > (rows[index - 1] ?? row));
}

function indexesIn({ first, last }: RowRun): number[] {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

/** Every row of the file is a line or in one hidden run, once, and the lines of each side are in order. */
function isWholeAndInOrder(table: readonly TableRow[], rowCount: number): boolean {
  const lines = linesOf(table);
  const hidden = table.flatMap((row) =>
    row.kind === TableRowKind.hidden ? indexesIn(row.run) : [],
  );
  const shown = lines.flatMap(({ old, now }) =>
    [...new Set([old, now])].flatMap((row) => row ?? []),
  );
  const all = [...shown, ...hidden].sort((left, right) => left - right);

  return (
    all.length === rowCount &&
    isInOrder(all) &&
    isInOrder(lines.flatMap(({ old }) => old ?? [])) &&
    isInOrder(lines.flatMap(({ now }) => now ?? []))
  );
}

/** Reads the labels from top to bottom, as a reviewer would. */
function areOwnersTold(table: readonly TableRow[], { file, owner: own }: OpenedPart): boolean {
  const ownerAt = (index: number | undefined): LineOwner | undefined =>
    index === undefined ? undefined : file.rows[index]?.owner;
  let told = { base: own, head: own };

  return table.every((row) => {
    switch (row.kind) {
      case TableRowKind.hidden:
      case TableRowKind.missing:
        told = { base: own, head: own };

        return true;
      case TableRowKind.owner:
        for (const side of row.side === undefined ? Object.values(Side) : [row.side]) {
          told[side] = row.owner;
        }

        return true;
      case TableRowKind.line:
        return [
          { owner: ownerAt(row.old), said: told.base },
          { owner: ownerAt(row.now), said: told.head },
        ].every(({ owner, said }) => owner === undefined || owner === said);
      case TableRowKind.gap:
      case TableRowKind.place:
        return true;
    }
  });
}

function problemsOf(part: OpenedPart, shown: readonly RowRun[], columns: Columns): string[] {
  const { file, gaps } = part;
  const table = tableRows(part, shown, columns);
  const isShown = (row: number): boolean =>
    shown.some(({ first, last }) => row >= first && row <= last);
  const labels = table.flatMap((row) => (row.kind === TableRowKind.gap ? [row.mark] : []));
  const expected = gaps.filter(({ row }) => isShown(row));
  const areGapsTold =
    labels.length === expected.length && expected.every((mark) => labels.includes(mark));

  return [
    ...(isWholeAndInOrder(table, file.rows.length) ? [] : ['lines twice, missing or out of order']),
    ...(areOwnersTold(table, part) ? [] : ['a changed line whose owner is not told']),
    ...(areGapsTold ? [] : ['a gap in view without a label, or a label too many']),
  ].map((problem) => `${file.filePath}, ${columns}: ${problem}`);
}

/** What a first look has to show: some code, and every changed line and gap of it, up to the limit. */
function missingAtFirst(
  { file, runs, owner, gaps }: OpenedPart,
  first: readonly RowRun[],
): string[] {
  const shown = new Set(first.flatMap(indexesIn));
  const inCode = new Set(runs.flatMap(indexesIn));
  const own = file.rows.flatMap((row, index) =>
    owner !== undefined && row.owner === owner ? [index] : [],
  );
  const kept = [...own, ...gaps.map(({ row }) => row)].filter((row) => inCode.has(row));
  const isAtLimit = shown.size >= FIRST_ROWS;

  return [
    ...(runs.length === 0 || shown.size > 0 ? [] : ['no code at first']),
    ...(isAtLimit || kept.every((row) => shown.has(row))
      ? []
      : ['not every changed line at first']),
    ...(shown.size > FIRST_ROWS + 6 ? ['too much at first'] : []),
  ].map((problem) => `${file.filePath}: ${problem}`);
}

/** What the table gets wrong about a piece of code: at first, with more of it opened, and as a whole. */
export function tableProblems(part: OpenedPart): string[] {
  const count = part.file.rows.length;
  const first = firstRows(part);
  const more = hiddenRuns(first, count).map(({ first: from }) => ({ first: from, last: from }));
  let whole = first;

  while (hiddenRuns(whole, count).length > 0) {
    whole = wholeFile(whole, count);
  }

  return [
    ...missingAtFirst(part, first),
    ...[first, showRows(first, more, count), whole].flatMap((shown) =>
      Object.values(Columns).flatMap((columns) => problemsOf(part, shown, columns)),
    ),
  ];
}
