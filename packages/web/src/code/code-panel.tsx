import { memo, useLayoutEffect, useMemo, useRef, type JSX, type RefObject } from 'react';
import type { PageMemory } from '../page-memory.js';
import type { CodeRef } from '../model/code-refs.js';
import type { Review } from '../model/review.js';
import { keepPlace, type CodePlace } from './code-place.js';
import { OpenedCode } from './opened-code.js';
import { panelActions } from './panel-actions.js';
import { useOwnClicks, usePanelFocus } from './panel-focus.js';
import { PanelHead } from './panel-head.js';
import { PanelLayout, openStep } from './panel-state.js';
import { ReadingOrder } from './reading-order.js';
import { openedParts, type OpenedPart } from './shown-rows.js';

function useParts(details: Review['details'], code: CodeRef | undefined): readonly OpenedPart[] {
  return useMemo(
    () => (code === undefined ? [] : openedParts(details.ofCode(code), details, code.piece)),
    [details, code],
  );
}

function useKeptPlace(
  placeRef: RefObject<CodePlace | undefined>,
): RefObject<HTMLDivElement | null> {
  const contentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(
    () => (contentRef.current === null ? undefined : keepPlace(contentRef.current, placeRef)),
    [placeRef],
  );

  return contentRef;
}

interface CodePanelProps extends Pick<
  PageMemory,
  'panel' | 'change' | 'changePanel' | 'orderPlaceRef'
> {
  review: Review;
}

/** The code that is open, or else the reading order. */
export const CodePanel = memo(
  ({ review, orderPlaceRef, ...memory }: CodePanelProps): JSX.Element => {
    const { panel } = memory;
    const step = openStep(panel);
    const parts = useParts(review.details, step?.code);
    const actions = panelActions(review, memory);
    const { panelRef, titleRef } = usePanelFocus(memory);
    const contentRef = useKeptPlace(step?.placeRef ?? orderPlaceRef);
    const onClickCapture = useOwnClicks();

    return (
      <section
        ref={panelRef}
        aria-label="Code panel"
        tabIndex={-1}
        className="code-panel"
        onClickCapture={onClickCapture}
        onKeyDown={({ key, repeat }) => {
          if (key === 'Escape' && !repeat) {
            (panel.layout === PanelLayout.full ? actions.toggleFull : actions.close)();
          }
        }}
      >
        <PanelHead
          stories={review.stories}
          panel={panel}
          parts={parts}
          actions={actions}
          titleRef={titleRef}
        />
        <div
          role="group"
          aria-label={step === undefined ? 'Pieces in reading order' : 'Code and its links'}
          tabIndex={0}
          className="panel-body"
        >
          <div ref={contentRef}>
            {step === undefined ? (
              <ReadingOrder stories={review.stories} onOpen={actions.open} />
            ) : (
              <OpenedCode
                review={review}
                step={step}
                parts={parts}
                memory={memory}
                actions={actions}
              />
            )}
          </div>
        </div>
      </section>
    );
  },
);
