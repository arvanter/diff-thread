import { useMemo, useState, type JSX } from 'react';
import type { CodePart } from '../model/code-parts.js';
import type { CodeRow } from '../model/code-rows.js';
import type { Review } from '../model/review.js';
import type { SetAsideKind } from '../model/set-aside.js';
import type { UnplacedChange } from '../model/unplaced-change.js';
import type { SectionProps } from '../app/section.js';
import { CodeView } from './code-view.js';
import { openedParts, withRows, type ShownRows } from './shown-rows.js';

interface ListedCodeProps extends Pick<SectionProps, 'review' | 'memory'> {
  /** Whose changed lines they are. */
  owner: SetAsideKind | UnplacedChange;
  /** The path that the list gives. */
  filePath: string;
}

function partsOf(
  { details }: Review,
  { owner, filePath }: Pick<ListedCodeProps, 'owner' | 'filePath'>,
): CodePart[] {
  return typeof owner === 'string' ? details.ofEntry(owner, filePath) : details.ofChange(owner);
}

/** The changed lines that an entry in a list stands for. */
export const ListedCode = ({ review, memory, owner, filePath }: ListedCodeProps): JSX.Element => {
  const [shown, setShown] = useState<ShownRows>(new Map());
  const [wholeLines, setWholeLines] = useState<ReadonlySet<CodeRow>>(new Set());
  const parts = useMemo(
    () => openedParts(partsOf(review, { owner, filePath }), review.details, owner),
    [review, owner, filePath],
  );

  return (
    <CodeView
      parts={parts}
      namedPath={filePath}
      columns={memory.listColumns}
      onColumns={memory.changeListColumns}
      shown={shown}
      onShow={(file, rows) => {
        setShown((before) => withRows(before, file, rows));
      }}
      onReset={(file) => {
        setShown((before) => withRows(before, file));
      }}
      wholeLines={wholeLines}
      onShowWholeLine={(line) => {
        setWholeLines((before) => new Set([...before, line]));
      }}
    />
  );
};
