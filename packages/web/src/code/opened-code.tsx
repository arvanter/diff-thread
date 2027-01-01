import type { JSX } from 'react';
import type { PageMemory } from '../app/page-memory.js';
import { codeOf } from '../model/code-refs.js';
import type { Review } from '../model/review.js';
import { CodeLinks } from './code-links.js';
import { CodeNotes } from './code-notes.js';
import { CodeView } from './code-view.js';
import type { PanelActions } from './panel-actions.js';
import { columnsIn, showMore, showWholeLine, type PanelStep } from './panel-state.js';
import type { OpenedPart } from './shown-rows.js';

export interface OpenedCodeProps {
  review: Review;
  step: PanelStep;
  parts: readonly OpenedPart[];
  memory: Pick<PageMemory, 'panel' | 'changePanel'>;
  actions: PanelActions;
}

export const OpenedCode = ({
  review,
  step: { code, spot, shown, wholeLines },
  parts,
  memory: { panel, changePanel },
  actions,
}: OpenedCodeProps): JSX.Element => (
  <>
    <CodeNotes review={review} code={code} parts={parts} onOpenCircle={actions.followCircle} />
    <CodeView
      parts={parts}
      namedPath={code.place.filePath}
      columns={columnsIn(panel)}
      onColumns={actions.showColumns}
      shown={shown}
      onShow={(file, rows) => {
        changePanel((before) => showMore(before, file, rows));
      }}
      onReset={(file) => {
        changePanel((before) => showMore(before, file));
      }}
      wholeLines={wholeLines}
      onShowWholeLine={(line) => {
        changePanel((before) => showWholeLine(before, line));
      }}
      onOpen={(piece) => {
        actions.follow(codeOf(piece));
      }}
      {...(spot === undefined ? {} : { spot })}
    />
    <CodeLinks
      review={review}
      code={code}
      onOpen={actions.follow}
      onOpenLink={actions.followLink}
    />
  </>
);
