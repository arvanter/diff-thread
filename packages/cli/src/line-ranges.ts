export function lineRanges(lines: readonly number[]): string {
  const sorted = [...new Set(lines)].sort((left, right) => left - right);
  const runs: { first: number; last: number }[] = [];

  for (const line of sorted) {
    const run = runs.at(-1);

    if (run?.last === line - 1) {
      run.last = line;
    } else {
      runs.push({ first: line, last: line });
    }
  }

  return runs
    .map((run) =>
      run.first === run.last ? String(run.first) : `${String(run.first)}-${String(run.last)}`,
    )
    .join(', ');
}
