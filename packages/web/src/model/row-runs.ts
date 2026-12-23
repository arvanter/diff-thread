/** Rows by their index, `last` included. */
export interface RowRun {
  first: number;
  last: number;
}

export function rowsInRun({ first, last }: RowRun): number {
  return last - first + 1;
}

export function rowsInRuns(runs: readonly RowRun[]): number {
  return runs.reduce((sum, run) => sum + rowsInRun(run), 0);
}

export function isInRun(row: number, { first, last }: RowRun): boolean {
  return row >= first && row <= last;
}

/** From top to bottom, with at least one row between them. */
export function mergeRuns(runs: readonly RowRun[]): RowRun[] {
  const merged: RowRun[] = [];

  for (const run of [...runs].sort((left, right) => left.first - right.first)) {
    const before = merged.at(-1);

    if (before !== undefined && run.first <= before.last + 1) {
      before.last = Math.max(before.last, run.last);
    } else {
      merged.push({ ...run });
    }
  }

  return merged;
}
