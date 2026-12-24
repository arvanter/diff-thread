import { ChangeKind, type ReviewPackage } from '@diffthread/core';
import type { OpenedPart } from '../../../web/src/code/shown-rows.js';
import { codeFiles } from '../../../web/src/model/code-files.js';
import { codeParts, type CodePart } from '../../../web/src/model/code-parts.js';
import { codeRefs } from '../../../web/src/model/code-refs.js';
import { gapMarks } from '../../../web/src/model/gap-marks.js';
import type { LineOwner } from '../../../web/src/model/line-owners.js';
import { reviewOf } from '../../../web/src/model/review.js';
import { tableProblems } from '../../../web/test/helpers/table-rules.js';

/** What the page gets wrong in the table of every piece, all unchanged code and every set-aside file. */
export function pageTableProblems(reviewPackage: ReviewPackage): string[] {
  const { walkthrough } = reviewPackage;
  const review = reviewOf(reviewPackage);
  const { ofCode, ofChange, ofEntry } = codeParts(walkthrough, codeFiles(reviewPackage, review));
  const gapsIn = gapMarks(review.gaps);
  const refTo = codeRefs(review.stories, walkthrough);
  const opened = (parts: readonly CodePart[], owner?: LineOwner): OpenedPart[] =>
    parts.map((part) => ({
      ...part,
      ...(owner === undefined ? {} : { owner }),
      gaps: gapsIn(part.file),
    }));

  return [
    ...review.stories.flatMap(({ pieces }) =>
      pieces.flatMap((piece) => {
        const { change, symbol } = piece.change;

        return opened(ofCode(refTo(symbol, { isOldCode: change === ChangeKind.removed })), piece);
      }),
    ),
    ...walkthrough.context.symbols.flatMap(({ symbol }) => opened(ofCode(refTo(symbol)))),
    ...review.unplaced.flatMap((change) => opened(ofChange(change), change)),
    ...review.setAside.flatMap(({ kind, entries }) =>
      entries.flatMap(({ filePath }) => opened(ofEntry(kind, filePath), kind)),
    ),
  ].flatMap(tableProblems);
}
