import { memo, useId, useMemo, type JSX } from 'react';
import { CodePanel } from '../code/code-panel.js';
import { useOpenCard, useOpenLine } from '../code/panel-actions.js';
import { PanelLayout, openStep } from '../code/panel-state.js';
import { storyWarnings, type FactGroup } from '../model/facts.js';
import type { Review } from '../model/review.js';
import { closedSize } from './box-text.js';
import { cardSize, cardText } from './card-text.js';
import { layoutOf, type MapSizes } from './layout.js';
import { MapAndPanel } from './map-and-panel.js';
import { MapLegend } from './map-legend.js';
import type { PageMemory } from '../page-memory.js';
import type { MapSpot, MapState } from './map-state.js';
import { MapToolbar } from './map-toolbar.js';
import { MapView } from './map-view.js';
import { useShownPath } from './shown-path.js';
import { StoriesOnMap, type StoriesOnMapProps } from './stories-on-map.js';

function sizesFor(
  facts: readonly FactGroup[],
  { openStories, mode }: Pick<MapState, 'openStories' | 'mode'>,
): MapSizes {
  return {
    isOpen: (storyNumber) => openStories.has(storyNumber),
    ofCard: (node) => cardSize(cardText(node, mode), mode),
    ofClosed: ({ story }) => closedSize(story, storyWarnings(story, facts).length),
  };
}

interface MapOfStoriesProps extends StoriesOnMapProps {
  /** The card to keep in sight. */
  openedSpot: MapSpot | undefined;
  helpId: string;
}

/** Drawn again only for what is on the map, and not for every change in the panel. */
const MapOfStories = memo(({ helpId, openedSpot, ...props }: MapOfStoriesProps): JSX.Element => (
  <MapView
    layout={props.layout}
    placeRef={props.placeRef}
    openedSpot={openedSpot}
    change={props.change}
    helpId={helpId}
  >
    <StoriesOnMap {...props} />
  </MapView>
));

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
  const { facts, trees } = review;
  const { state, change, placeRef, panel, reviewed } = memory;
  const { openStories, mode } = state;
  const helpId = useId();
  const layout = useMemo(
    () => layoutOf(trees, sizesFor(facts, { openStories, mode })),
    [facts, trees, openStories, mode],
  );
  const shownPath = useShownPath(review, state, layout);
  const step = openStep(panel);
  const openedCard = step?.circle === undefined ? step?.card : undefined;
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
            <MapOfStories
              review={review}
              state={state}
              change={change}
              reviewed={reviewed}
              placeRef={placeRef}
              layout={layout}
              path={shownPath?.onMap}
              openedSpot={step?.card}
              openedCard={openedCard}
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
          trees={trees}
          shownPath={shownPath}
          hasOpenedCard={openedCard !== undefined}
          hasReviewed={reviewed.size > 0}
          helpId={helpId}
        />
      )}
    </>
  );
};
