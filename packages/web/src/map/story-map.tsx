import { useId, useMemo, type JSX } from 'react';
import { storyWarnings, type FactGroup } from '../model/facts.js';
import type { Review } from '../model/review.js';
import { closedSize } from './box-text.js';
import { cardSize, cardText } from './card-text.js';
import { layoutOf, type MapSizes } from './layout.js';
import { MapLegend } from './map-legend.js';
import type { MapMemory } from './map-memory.js';
import type { MapState } from './map-state.js';
import { MapToolbar } from './map-toolbar.js';
import { MapView } from './map-view.js';
import { StoriesOnMap } from './stories-on-map.js';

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

interface StoryMapProps {
  review: Review;
  map: MapMemory;
}

export const StoryMap = ({ review, map }: StoryMapProps): JSX.Element => {
  const { facts, trees } = review;
  const { openStories, mode } = map.state;
  const helpId = useId();
  const layout = useMemo(
    () => layoutOf(trees, sizesFor(facts, { openStories, mode })),
    [facts, trees, openStories, mode],
  );

  return (
    <>
      <MapToolbar review={review} map={map} />
      <MapView layout={layout} map={map} helpId={helpId}>
        <StoriesOnMap review={review} map={map} layout={layout} />
      </MapView>
      <MapLegend trees={trees} helpId={helpId} />
    </>
  );
};
