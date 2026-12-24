import {
  ChangeKind,
  Side,
  symbolIdToKey,
  type CodeRange,
  type DiffHunk,
  type SymbolChange,
  type SymbolId,
  type Walkthrough,
} from '@diffthread/core/types';
import type { CodeFile, CodeFiles } from './code-files.js';
import type { CodeRef } from './code-refs.js';
import type { CodeRow } from './code-rows.js';
import { lookupBy, uniqueBy } from './collections.js';
import { rowsOwnedBy, type LineOwner } from './line-owners.js';
import { isInRun, mergeRuns, type RowRun } from './row-runs.js';
import type { SetAsideKind } from './set-aside.js';
import type { UnplacedChange } from './unplaced-change.js';

/** Where the analysis says that code is in one file, also when its lines are not in the package. */
export interface DeclaredPlaces {
  /** How many places it has on each side. */
  count: Readonly<Record<Side, number>>;
  /** Whether its old lines and its new lines are in different runs. */
  isApart: boolean;
}

export interface CodePart {
  file: CodeFile;
  /** From top to bottom; empty when none of its lines is known. */
  runs: RowRun[];
  /** Absent for changed lines that are in no code the analysis knows the place of. */
  declared?: DeclaredPlaces;
}

export interface CodeParts {
  /** The files it is in, those with new code first. */
  ofCode: (code: CodeRef) => CodePart[];
  ofChange: (change: UnplacedChange) => CodePart[];
  /** The lines of a set-aside file that are in one group, with a few lines around them. */
  ofEntry: (kind: SetAsideKind, filePath: string) => CodePart[];
}

interface Declared {
  symbol: SymbolId;
  ranges: readonly CodeRange[];
  hunks?: readonly DiffHunk[];
  owner?: LineOwner;
}

const LINES_AROUND = 3;

const BOTH_SIDES: readonly Side[] = [Side.head, Side.base];

const SIDES: Record<ChangeKind, readonly Side[]> = {
  [ChangeKind.added]: [Side.head],
  [ChangeKind.removed]: [Side.base],
  [ChangeKind.modified]: BOTH_SIDES,
  [ChangeKind.signatureChanged]: BOTH_SIDES,
};

function rangesOn(sides: readonly Side[], ranges: readonly CodeRange[]): CodeRange[] {
  return sides.flatMap((side) => ranges.filter((range) => range.side === side));
}

function runOf({ side, startLine, endLine }: CodeRange, { rowAt }: CodeFile): RowRun[] {
  const lines = Array.from({ length: endLine - startLine + 1 }, (_, index) => startLine + index);
  const rows = lines.flatMap((line) => rowAt(side, line) ?? []);
  const [first] = rows;
  const last = rows.at(-1);

  return first === undefined || last === undefined ? [] : [{ first, last }];
}

function withLinesAround(index: number, rows: readonly CodeRow[]): RowRun {
  const run = { first: index, last: index };

  for (let step = 0; step < LINES_AROUND; step += 1) {
    if (run.first > 0 && rows[run.first]?.skipped === undefined) {
      run.first -= 1;
    }

    if (run.last < rows.length - 1 && rows[run.last + 1]?.skipped === undefined) {
      run.last += 1;
    }
  }

  return run;
}

interface FoundRuns extends Pick<CodePart, 'file' | 'runs'> {
  /** Only for a place where it is declared. */
  side?: Side;
}

function placesIn(found: readonly FoundRuns[], runs: readonly RowRun[]): DeclaredPlaces {
  const placesOn = (side: Side): FoundRuns[] => found.filter((place) => place.side === side);

  const runOn = (side: Side): RowRun | undefined => {
    const row = placesOn(side)[0]?.runs[0]?.first;

    return runs.find((run) => row !== undefined && isInRun(row, run));
  };

  const [before, now] = [runOn(Side.base), runOn(Side.head)];

  return {
    count: { base: placesOn(Side.base).length, head: placesOn(Side.head).length },
    isApart: before !== undefined && now !== undefined && before !== now,
  };
}

function partPerFile(found: readonly FoundRuns[]): CodePart[] {
  const foundIn = lookupBy(found, ({ file }) => file);

  return uniqueBy(found, ({ file }) => file).map(({ file }) => {
    const here = foundIn(file);
    const runs = mergeRuns(here.flatMap((place) => place.runs));
    const isDeclared = here.some(({ side }) => side !== undefined);

    return { file, runs, ...(isDeclared ? { declared: placesIn(here, runs) } : {}) };
  });
}

export function codeParts({ symbolRanges, repos }: Walkthrough, files: CodeFiles): CodeParts {
  const known = new Map(symbolRanges.map(({ symbol, ranges }) => [symbolIdToKey(symbol), ranges]));
  const rangesOf = (symbol: SymbolId): readonly CodeRange[] =>
    known.get(symbolIdToKey(symbol)) ?? [];

  const partsOf = ({ symbol, ranges, hunks = [], owner }: Declared): CodePart[] => {
    const declared = ranges.flatMap((range) => {
      const file = files.at({ ...symbol, filePath: range.filePath }, range.side);

      return file === undefined ? [] : [{ file, side: range.side, runs: runOf(range, file) }];
    });
    const changed = uniqueBy(
      hunks.flatMap((hunk) => files.listedAs(hunk) ?? []),
      (file) => file,
    ).map((file) => ({
      file,
      runs:
        owner === undefined
          ? []
          : rowsOwnedBy(owner, file.rows).map((row) => ({ first: row, last: row })),
    }));
    const found = partPerFile([...declared, ...changed]);
    const ownFile = files.listedAs(symbol);

    return found.length > 0 || ownFile === undefined ? found : [{ file: ownFile, runs: [] }];
  };

  const partsOfChange = ({ change, symbol, hunks }: SymbolChange, owner: LineOwner): CodePart[] =>
    partsOf({ symbol, ranges: rangesOn(SIDES[change], rangesOf(symbol)), hunks, owner });

  return {
    ofCode: ({ symbol, piece, setAside }) => {
      if (piece !== undefined) {
        return partsOfChange(piece.change, piece);
      }

      const partsOn = (sides: readonly Side[]): CodePart[] =>
        partsOf({ symbol, ranges: rangesOn(sides, rangesOf(symbol)) });
      const inNewCode = setAside === undefined ? partsOn([Side.head]) : [];

      return inNewCode.some(({ runs }) => runs.length > 0) ? inNewCode : partsOn(BOTH_SIDES);
    },
    ofChange: (unplaced) => partsOfChange(unplaced.change, unplaced),
    ofEntry: (kind, filePath) =>
      repos
        .flatMap(({ id }) => files.listedAs({ repoId: id, filePath }) ?? [])
        .map((file) => ({
          file,
          runs: mergeRuns(
            rowsOwnedBy(kind, file.rows).map((row) => withLinesAround(row, file.rows)),
          ),
        })),
  };
}
