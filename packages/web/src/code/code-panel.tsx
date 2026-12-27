import { memo, useLayoutEffect, useMemo, useRef, type JSX, type RefObject } from 'react';
import type { PageMemory } from '../app/page-memory.js';
import { MapKind } from '../map/map-state.js';
import type { Review } from '../model/review.js';
import { CircleBar } from './circle-bar.js';
import { keepPlace, type CodePlace } from './code-place.js';
import { LinkBar } from './link-bar.js';
import { OpenedCircle } from './opened-circle.js';
import { OpenedCode, type OpenedCodeProps } from './opened-code.js';
import { panelActions } from './panel-actions.js';
import { useOwnClicks, usePanelFocus } from './panel-focus.js';
import { PanelHead } from './panel-head.js';
import { PanelLayout, openStep, showWholeLine, type PanelStep } from './panel-state.js';
import { ReadingOrder } from './reading-order.js';
import { openedParts, withLink, type OpenedPart } from './shown-rows.js';

function useParts(details: Review['details'], step: PanelStep | undefined): readonly OpenedPart[] {
  const { code, link, circle } = step ?? {};

  return useMemo(() => {
    const parts =
      code === undefined || circle !== undefined
        ? []
        : openedParts(details.ofCode(code), details, code.piece);

    return link === undefined ? parts : withLink(parts, link);
  }, [details, code, link, circle]);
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

function bodyName(step: PanelStep | undefined): string {
  if (step === undefined) {
    return 'Pieces in reading order';
  }

  return step.circle === undefined ? 'Code and its links' : 'The circle, step by step';
}

type PanelMemory = Pick<
  PageMemory,
  'panel' | 'change' | 'changePanel' | 'reviewed' | 'changeReviewed'
>;

interface PanelContentProps extends Omit<OpenedCodeProps, 'step' | 'memory'> {
  step: PanelStep | undefined;
  memory: PanelMemory;
}

const PanelContent = ({ step, ...props }: PanelContentProps): JSX.Element => {
  const { review, memory, actions } = props;

  if (step === undefined) {
    return (
      <ReadingOrder stories={review.stories} reviewed={memory.reviewed} onOpen={actions.open} />
    );
  }

  return step.circle === undefined ? (
    <OpenedCode step={step} {...props} />
  ) : (
    <OpenedCircle
      review={review}
      circle={step.circle}
      wholeLines={step.wholeLines}
      onShowWholeLine={(line) => {
        memory.changePanel((before) => showWholeLine(before, line));
      }}
      onOpenLink={actions.followLink}
    />
  );
};

interface OpenedBarProps extends PanelContentProps {
  mapKind: MapKind;
}

/** For the link or the circle that is open. */
const OpenedBar = ({
  review: { details },
  step,
  parts,
  memory: { panel },
  mapKind,
  actions,
}: OpenedBarProps): JSX.Element | null => {
  const { code, link, circle, spot } = step ?? {};

  if (code !== undefined && circle !== undefined) {
    const { circles = [] } = details.notesOn(code);

    return (
      <CircleBar
        circle={circle}
        code={code}
        circles={circles}
        isMapHidden={panel.layout === PanelLayout.full || mapKind === MapKind.group}
        actions={actions}
      />
    );
  }

  return link === undefined ? null : (
    <LinkBar link={link} spot={spot} parts={parts} actions={actions} />
  );
};

interface CodePanelProps extends PanelMemory, Pick<PageMemory, 'orderPlaceRef'> {
  review: Review;
  /** Which map stands beside it. */
  mapKind: MapKind;
}

/** The code or the circle that is open, or else the reading order. */
export const CodePanel = memo(
  ({ review, mapKind, orderPlaceRef, ...memory }: CodePanelProps): JSX.Element => {
    const { panel } = memory;
    const step = openStep(panel);
    const parts = useParts(review.details, step);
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
          review={review}
          mapKind={mapKind}
          panel={panel}
          parts={parts}
          actions={actions}
          marks={memory}
          titleRef={titleRef}
        />
        <div className="bar-and-body">
          <OpenedBar
            review={review}
            step={step}
            parts={parts}
            memory={memory}
            mapKind={mapKind}
            actions={actions}
          />
          <div role="group" aria-label={bodyName(step)} tabIndex={0} className="panel-body">
            <div ref={contentRef}>
              <PanelContent
                review={review}
                step={step}
                parts={parts}
                memory={memory}
                actions={actions}
              />
            </div>
          </div>
        </div>
      </section>
    );
  },
);
