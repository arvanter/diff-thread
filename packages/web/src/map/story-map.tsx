import { memo, useId, type JSX } from 'react';
import { CodePanel } from '../code/code-panel.js';
import { useOpenCard, useOpenLine } from '../code/panel-actions.js';
import { PanelLayout, openStep } from '../code/panel-state.js';
import type { Review } from '../model/review.js';
import type { OnMapProps } from './both-maps.js';
import { keyOf, spotOnMap, useDrawnMap, type ShownMap } from './drawn-map.js';
import { FoldersOnMap } from './folders-on-map.js';
import { MapAndPanel } from './map-and-panel.js';
import { MapLegend } from './map-legend.js';
import type { PageMemory } from '../app/page-memory.js';
import { MapKind, type MapSpot } from './map-state.js';
import { MapToolbar } from './map-toolbar.js';
import { MapView } from './map-view.js';
import { StoriesOnMap } from './stories-on-map.js';

interface DrawnMapProps extends Omit<OnMapProps, 'openedCard'> {
  review: Review;
  map: ShownMap;
  /** The card of what is open beside the map: its code, or a link or a circle there. */
  openedSpot: MapSpot | undefined;
  isCodeOpened: boolean;
  helpId: string;
}

/** Drawn again only for what is on the map, and not for every change in the panel. */
const DrawnMap = memo(
  ({ review, map, helpId, openedSpot, isCodeOpened, ...props }: DrawnMapProps): JSX.Element => {
    const { layout } = map;
    const onMap = { ...props, openedCard: isCodeOpened ? openedSpot : undefined };

    return (
      <MapView
        key={map.kind === MapKind.folder ? review.folderLevels.indexOf(map.level) : map.kind}
        mapKey={keyOf(map)}
        layout={layout}
        placesRef={props.placesRef}
        openedSpot={spotOnMap(review, map, openedSpot)}
        change={props.change}
        helpId={helpId}
      >
        {map.kind === MapKind.story ? <StoriesOnMap {...onMap} review={review} map={map} /> : null}
        {map.kind === MapKind.folder ? <FoldersOnMap {...onMap} map={map} /> : null}
      </MapView>
    );
  },
);

interface StoryMapProps {
  review: Review;
  memory: PageMemory;
}

const OpenedPanel = ({ review, memory }: StoryMapProps): JSX.Element => {
  const { panel, change, changePanel, orderPlaceRef, reviewed, changeReviewed } = memory;

  return (
    <CodePanel
      review={review}
      panel={panel}
      change={change}
      changePanel={changePanel}
      orderPlaceRef={orderPlaceRef}
      reviewed={reviewed}
      changeReviewed={changeReviewed}
    />
  );
};

export const StoryMap = ({ review, memory }: StoryMapProps): JSX.Element => {
  const { state, change, placesRef, groupLayoutOf, panel, reviewed } = memory;
  const helpId = useId();
  const { map, shownPath } = useDrawnMap(review, state, groupLayoutOf);
  const step = openStep(panel);
  const isCodeOpened = step !== undefined && step.circle === undefined;
  const onOpen = useOpenCard(memory);
  const onOpenLine = useOpenLine(review, memory);
  const isFull = panel.layout === PanelLayout.full;

  return (
    <>
      {isFull ? null : <MapToolbar review={review} memory={memory} shownPath={shownPath} />}
      <MapAndPanel
        panelWidthRef={memory.panelWidthRef}
        map={
          isFull ? null : (
            <DrawnMap
              review={review}
              map={map}
              state={state}
              change={change}
              reviewed={reviewed}
              placesRef={placesRef}
              openedSpot={step?.card}
              isCodeOpened={isCodeOpened}
              onOpen={onOpen}
              onOpenLine={onOpenLine}
              helpId={helpId}
            />
          )
        }
        panel={
          panel.layout === PanelLayout.closed ? null : (
            <OpenedPanel review={review} memory={memory} />
          )
        }
      />
      {isFull ? null : (
        <MapLegend
          trees={review.trees}
          level={map.level}
          shownPath={shownPath}
          hasOpenedCard={isCodeOpened && step.card !== undefined}
          hasReviewed={reviewed.size > 0}
          helpId={helpId}
        />
      )}
    </>
  );
};
