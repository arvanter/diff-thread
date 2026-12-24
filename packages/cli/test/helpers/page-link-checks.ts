import type { ReviewPackage } from '@diffthread/core';
import { codeFiles, type CodeFiles } from '../../../web/src/model/code-files.js';
import { codeParts, type CodeParts } from '../../../web/src/model/code-parts.js';
import type { CodeRef } from '../../../web/src/model/code-refs.js';
import type { CodeSpot } from '../../../web/src/model/code-spots.js';
import { codeLinks } from '../../../web/src/model/code-links.js';
import { connectionsOf, type Connection } from '../../../web/src/model/connections.js';
import { reviewOf, type Review } from '../../../web/src/model/review.js';
import { isInRun } from '../../../web/src/model/row-runs.js';

interface Opened {
  files: CodeFiles;
  parts: CodeParts;
}

function nameOf({ symbol }: CodeRef): string {
  return `${symbol.filePath}#${symbol.qualifiedName}`;
}

interface DrawnLine {
  from: CodeRef;
  to: CodeRef;
  isOldUse: boolean;
}

function drawnLines({ trees }: Review): DrawnLine[] {
  return trees
    .flatMap(({ nodes, others }) => [
      ...nodes.flatMap((to) =>
        to.from === undefined ? [] : [{ from: to.from, to, isOldUse: to.isOldUse }],
      ),
      ...others,
    ])
    .map(({ from, to, isOldUse }) => ({ from: from.code, to: to.code, isOldUse }));
}

/** From a shared file, the line goes against the use, which has no place. */
function linkUnder({ from, to }: DrawnLine, { details }: Review): Connection | undefined {
  const turned = details.connection(to, from);

  return details.connection(from, to) ?? (turned?.places.length === 0 ? turned : undefined);
}

function linesWithoutLink(review: Review): string[] {
  return drawnLines(review).flatMap((line) => {
    const link = linkUnder(line, review);
    const name = `${nameOf(line.from)} to ${nameOf(line.to)}`;

    if (link === undefined) {
      return [`${name}: a line without a link`];
    }

    return link.isOldUse === line.isOldUse ? [] : [`${name}: not drawn as the use that it is`];
  });
}

function circlesWithoutLink({ facts, details }: Review): string[] {
  return facts
    .flatMap(({ found }) => found)
    .flatMap(({ circle = [] }) =>
      circle.slice(1).flatMap((to, index) => {
        const from = circle[index];

        return from !== undefined && details.connection(from, to) !== undefined
          ? []
          : [`${nameOf(to)}: a step of a circle without a link`];
      }),
    );
}

function isPlacedIn(code: CodeRef, spot: CodeSpot, { files, parts }: Opened): boolean {
  const file = files.at({ ...code.symbol, filePath: spot.filePath }, spot.side);
  const row = file?.rowAt(spot.side, spot.start.line);

  return parts
    .ofCode(code)
    .some(
      (part) =>
        part.file === file && row !== undefined && part.runs.some((run) => isInRun(row, run)),
    );
}

function placesElsewhere(connections: readonly Connection[], opened: Opened): string[] {
  return connections.flatMap(({ from, to, places }) =>
    places
      .filter(({ spot }) => !isPlacedIn(from, spot, opened))
      .map(({ spot }) => {
        const line = `${spot.side} ${spot.filePath}:${String(spot.start.line)}`;

        return `${nameOf(from)} to ${nameOf(to)}: ${line} is not in it`;
      }),
  );
}

/** What the page gets wrong about the links of a real package and the places behind them. */
export function pageLinkProblems(reviewPackage: ReviewPackage): string[] {
  const review = reviewOf(reviewPackage);
  const files = codeFiles(reviewPackage, review);
  const parts = codeParts(reviewPackage.walkthrough, files);
  const connections = connectionsOf(codeLinks(reviewPackage.walkthrough, review.stories));

  return [
    ...linesWithoutLink(review),
    ...circlesWithoutLink(review),
    ...placesElsewhere(connections, { files, parts }),
  ];
}
