import {
  ChangeKind,
  Side,
  symbolIdToKey,
  type CodeRange,
  type ReviewPackage,
} from '@diffthread/core';
import { codeFiles, type CodeFile, type CodeFiles } from '../../../web/src/model/code-files.js';
import { codeParts, type CodePart, type CodeParts } from '../../../web/src/model/code-parts.js';
import { codeRefs, type CodeRef } from '../../../web/src/model/code-refs.js';
import { gapMarks } from '../../../web/src/model/gap-marks.js';
import type { LineOwner } from '../../../web/src/model/line-owners.js';
import { reviewOf, type Review } from '../../../web/src/model/review.js';

interface Opened {
  reviewPackage: ReviewPackage;
  review: Review;
  files: CodeFiles;
  parts: CodeParts;
}

function rowsIn(part: CodePart | undefined): Set<number> {
  return new Set(
    (part?.runs ?? []).flatMap(({ first, last }) =>
      Array.from({ length: last - first + 1 }, (_, index) => first + index),
    ),
  );
}

function ownRows(owner: LineOwner | undefined, { rows }: CodeFile): number[] {
  return rows.flatMap((row, index) => (owner !== undefined && row.owner === owner ? [index] : []));
}

function sideOfUnchanged(ranges: readonly CodeRange[]): Side[] {
  return [ranges.some(({ side }) => side === Side.head) ? Side.head : Side.base];
}

function sidesOf(code: CodeRef, ranges: readonly CodeRange[]): Side[] {
  if (code.piece === undefined) {
    return code.setAside === undefined ? sideOfUnchanged(ranges) : Object.values(Side);
  }

  switch (code.piece.change.change) {
    case ChangeKind.added:
      return [Side.head];
    case ChangeKind.removed:
      return [Side.base];
    default:
      return Object.values(Side);
  }
}

/** Every line of the code and every changed line of its own has to be shown, and no run may start or end elsewhere. */
function codeMisplaced(code: CodeRef, { reviewPackage, files, parts }: Opened): string[] {
  const { symbolRanges } = reviewPackage.walkthrough;
  const name = `${code.symbol.filePath}#${code.symbol.qualifiedName}`;
  const key = symbolIdToKey(code.symbol);
  const all = symbolRanges.find(({ symbol }) => symbolIdToKey(symbol) === key)?.ranges ?? [];
  const ranges = all.filter(({ side }) => sidesOf(code, all).includes(side));
  const found = parts.ofCode(code);
  const expected = found.map(({ file }) => {
    const inFile = ranges.filter(
      ({ side, filePath }) => files.at({ ...code.symbol, filePath }, side) === file,
    );
    const declared = file.rows.flatMap((row, index) =>
      inFile.some(({ side, startLine, endLine }) => {
        const line = row[side] ?? 0;

        return line >= startLine && line <= endLine;
      })
        ? [index]
        : [],
    );

    return new Set([...declared, ...ownRows(code.piece, file)]);
  });
  const isShown = expected.every((rows, index) => {
    const shown = rowsIn(found[index]);

    return [...rows].every((row) => shown.has(row));
  });
  const areEndsRight = found.every(({ runs }, index) =>
    runs.every(({ first, last }) => [first, last].every((row) => expected[index]?.has(row))),
  );
  const isAnyRow = found.some(({ runs }) => runs.length > 0);

  return [
    ...(isAnyRow || ranges.length === 0 ? [] : [`${name}: no line`]),
    ...(isShown ? [] : [`${name}: not all of it is shown`]),
    ...(areEndsRight ? [] : [`${name}: starts or ends at a line that is not its own`]),
  ];
}

function entriesMisplaced({ review, parts }: Opened): string[] {
  return review.setAside.flatMap(({ kind, entries }) =>
    entries.flatMap(({ filePath, lines }) => {
      const found = parts.ofEntry(kind, filePath);
      const own = found.flatMap(({ file }) => ownRows(kind, file));
      const isShown = found.every((part) =>
        ownRows(kind, part.file).every((row) => rowsIn(part).has(row)),
      );
      const count = lines === undefined ? undefined : lines.added + lines.removed;

      return isShown && (count === undefined || count === own.length)
        ? []
        : [`${filePath}: not all lines of ${kind} are shown`];
    }),
  );
}

function gapsMisplaced({ review, files }: Opened): string[] {
  const marksIn = gapMarks(review.gaps);

  return review.gaps.flatMap(({ gaps }) =>
    gaps.flatMap((gap) =>
      gap.spots.flatMap((spot) => {
        const file = files.at({ ...gap.code.symbol, filePath: spot.filePath }, spot.side);
        const mark = file && marksIn(file).find((found) => found.spot === spot);
        const row = mark && file.rows[mark.row];
        const { line } = spot.isExact ? spot.end : spot.start;

        return row?.[spot.side] === line ? [] : [`${spot.filePath}: no label for ${gap.text}`];
      }),
    ),
  );
}

/** What the page gets wrong about where the code, the gaps and the set-aside lines of a real package are. */
export function pagePartProblems(reviewPackage: ReviewPackage): string[] {
  const { walkthrough } = reviewPackage;
  const review = reviewOf(reviewPackage);
  const files = codeFiles(reviewPackage, review);
  const parts = codeParts(walkthrough, files);
  const opened = { reviewPackage, review, files, parts };
  const refTo = codeRefs(review.stories, walkthrough);
  const pieces = review.stories.flatMap((story) => story.pieces);
  const changed = pieces.map((piece) => {
    const isOldCode = piece.change.change === ChangeKind.removed;

    return refTo(piece.change.symbol, { isOldCode });
  });
  const unchanged = walkthrough.context.symbols.map(({ symbol }) => refTo(symbol));

  return [
    ...changed.flatMap((code, index) =>
      code.piece === pieces[index] ? [] : [`${code.symbol.qualifiedName}: another piece`],
    ),
    ...[...changed, ...unchanged].flatMap((code) => codeMisplaced(code, opened)),
    ...entriesMisplaced(opened),
    ...gapsMisplaced(opened),
  ];
}
