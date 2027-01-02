import { memo, useLayoutEffect, useMemo, useRef, type JSX, type RefObject } from 'react';
import type { PageMemory } from '../app/page-memory.js';
import { MapKind } from '../map/map-state.js';
import type { Picked } from '../model/paths.js';
import type { Review } from '../model/review.js';
import { CircleBar } from './circle-bar.js';
import { keepPlace, type CodePlace } from './code-place.js';
import { LinkBar } from './link-bar.js';
import { linksOfLineList } from './links-of-line.js';
import { OpenedCircle } from './opened-circle.js';
import { OpenedCode, type OpenedCodeProps } from './opened-code.js';
import { panelActions, type PanelActions } from './panel-actions.js';
import { useOwnClicks, usePanelFocus } from './panel-focus.js';
import { PanelBar } from './panel-bar.js';
import { PanelHead, type PanelList } from './panel-head.js';
import {
  PanelLayout,
  openStep,
  showWholeLine,
  type OpenList,
  type PanelState,
  type PanelStep,
} from './panel-state.js';
import { PiecesOfFile } from './pieces-of-file.js';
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

function bodyName(step: PanelStep | undefined, list: PanelList | undefined): string {
  if (list !== undefined) {
    return list.contentName;
  }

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
  list: PanelList | undefined;
  memory: PanelMemory;
}

const PanelContent = ({ step, list, ...props }: PanelContentProps): JSX.Element => {
  const { review, memory, actions } = props;

  if (list !== undefined) {
    return list.content;
  }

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

interface OpenedBarProps extends Omit<PanelContentProps, 'list'> {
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
        isReadOut={panel.layout === PanelLayout.full || mapKind === MapKind.group}
        actions={actions}
      />
    );
  }

  return link === undefined ? null : (
    <LinkBar link={link} spot={spot} parts={parts} actions={actions} />
  );
};

/** For the file that the code was opened with. A file with one piece has said it all in the title. */
const OpenedFile = ({
  step,
  memory: { reviewed },
  actions,
}: Pick<PanelContentProps, 'step' | 'memory' | 'actions'>): JSX.Element | null => {
  const { code, file, placeRef } = step ?? {};
  const isListed = file !== undefined && file.cards.length > 1;

  return code === undefined || placeRef === undefined || !isListed ? null : (
    <PiecesOfFile
      key={file.path}
      file={file}
      openCode={code}
      opening={placeRef}
      reviewed={reviewed}
      onOpen={(piece) => {
        actions.openInFile(file, piece);
      }}
    />
  );
};

interface ShownList extends Partial<OpenList> {
  list?: PanelList;
}

function listIn(
  panel: PanelState,
  { openInLine }: PanelActions,
  listOfMap: PanelList | undefined,
): ShownList {
  const { openLine, list } = panel;

  if (openLine !== undefined) {
    return openStep(panel) === undefined
      ? { list: linksOfLineList(openLine.line, openInLine), placeRef: openLine.placeRef }
      : {};
  }

  return listOfMap === undefined ? {} : { list: listOfMap, ...list };
}

interface BarAndBodyProps extends PanelContentProps, Pick<OpenedBarProps, 'mapKind'> {
  contentRef: RefObject<HTMLDivElement | null>;
}

const BarAndBody = ({ contentRef, mapKind, ...props }: BarAndBodyProps): JSX.Element => (
  <div className="bar-and-body">
    <OpenedBar mapKind={mapKind} {...props} />
    <div
      role="group"
      aria-label={bodyName(props.step, props.list)}
      tabIndex={0}
      className="panel-body"
    >
      <div ref={contentRef}>
        <PanelContent {...props} />
      </div>
    </div>
  </div>
);

interface CodePanelProps extends PanelMemory, Pick<PageMemory, 'orderPlaceRef'> {
  review: Review;
  /** What stands out on the map. */
  picked: Picked | undefined;
  /** Which map stands beside it. */
  mapKind: MapKind;
  /** Of what is on the map, while it is open. Another value has the panel drawn again. */
  list: PanelList | undefined;
}

/** The code, the circle or the list that is open, or else the reading order. */
export const CodePanel = memo(
  ({
    review,
    picked,
    mapKind,
    list: listOfMap,
    orderPlaceRef,
    ...memory
  }: CodePanelProps): JSX.Element => {
    const { panel } = memory;
    const step = openStep(panel);
    const parts = useParts(review.details, step);
    const actions = panelActions(review, memory);
    const { panelRef, titleRef } = usePanelFocus(memory);
    const { list, placeRef } = listIn(panel, actions, listOfMap);
    const contentRef = useKeptPlace(step?.placeRef ?? placeRef ?? orderPlaceRef);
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
        <OpenedFile step={step} memory={memory} actions={actions} />
        <PanelBar review={review} picked={picked} memory={memory} />
        <div className="head-and-code">
          <PanelHead
            review={review}
            mapKind={mapKind}
            panel={panel}
            list={list}
            actions={actions}
            marks={memory}
            titleRef={titleRef}
          />
          <BarAndBody
            review={review}
            mapKind={mapKind}
            step={step}
            list={list}
            parts={parts}
            memory={memory}
            actions={actions}
            contentRef={contentRef}
          />
        </div>
      </section>
    );
  },
);
