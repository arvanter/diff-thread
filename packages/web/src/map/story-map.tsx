import { memo, useId, useMemo, type JSX } from 'react';
import { CodePanel } from '../code/code-panel.js';
import { useOpenCard } from '../code/panel-actions.js';
import { PanelLayout, openStep } from '../code/panel-state.js';
import { storyWarnings, type FactGroup } from '../model/facts.js';
import type { Review } from '../model/review.js';
import { closedSize } from './box-text.js';
import { cardSize, cardText } from './card-text.js';
import { layoutOf, type MapSizes } from './layout.js';
import { MapAndPanel } from './map-and-panel.js';
import { MapLegend } from './map-legend.js';
import type { PageMemory } from '../page-memory.js';
import type { MapState } from './map-state.js';
import { MapToolbar } from './map-toolbar.js';
import { MapView } from './map-view.js';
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
  helpId: string;
}

/** Drawn again only for what is on the map, and not for every change in the panel. */
const MapOfStories = memo(({ helpId, ...props }: MapOfStoriesProps): JSX.Element => (
  <MapView
    layout={props.layout}
    placeRef={props.placeRef}
    openedSpot={props.openedSpot}
    helpId={helpId}
  >
    <StoriesOnMap {...props} />
  </MapView>
));

interface StoryMapProps {
  review: Review;
  memory: PageMemory;
}

export const StoryMap = ({ review, memory }: StoryMapProps): JSX.Element => {
  const { facts, trees } = review;
  const { state, change, placeRef, panel, changePanel, orderPlaceRef } = memory;
  const { openStories, mode } = state;
  const helpId = useId();
  const layout = useMemo(
    () => layoutOf(trees, sizesFor(facts, { openStories, mode })),
    [facts, trees, openStories, mode],
  );
  const openedSpot = openStep(panel)?.card;
  const onOpen = useOpenCard(memory);
  const isFull = panel.layout === PanelLayout.full;

  return (
    <>
      {isFull ? null : <MapToolbar review={review} memory={memory} />}
      <MapAndPanel
        panelWidthRef={memory.panelWidthRef}
        map={
          isFull ? null : (
            <MapOfStories
              review={review}
              state={state}
              change={change}
              placeRef={placeRef}
              layout={layout}
              openedSpot={openedSpot}
              onOpen={onOpen}
              helpId={helpId}
            />
          )
        }
        panel={
          panel.layout === PanelLayout.closed ? null : (
            <CodePanel
              review={review}
              panel={panel}
              change={change}
              changePanel={changePanel}
              orderPlaceRef={orderPlaceRef}
            />
          )
        }
      />
      {isFull ? null : (
        <MapLegend trees={trees} hasOpenedCard={openedSpot !== undefined} helpId={helpId} />
      )}
    </>
  );
};
