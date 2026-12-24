import type { JSX } from 'react';

import type { Review } from '../model/review.js';
import type { Piece, ReviewStory } from '../model/stories.js';
import { BoxesOnMap, type OnMapProps } from './both-maps.js';
import type { MapByStory } from './drawn-map.js';
import { goTo, isStoryPicked, spotOf, togglePath, toggleStory, type MapSpot } from './map-state.js';
import { PathOnTop } from './path-lines.js';
import { StoryBox } from './story-box.js';
import { useShowFocused, useSteadyMap, useTarget } from './use-map-moves.js';
import { boxInFocus, boxOfPathButton } from './view.js';

interface StoriesOnMapProps extends OnMapProps {
  review: Review;
  map: MapByStory;
}

export const StoriesOnMap = ({
  review: { facts, trees },
  state,
  change,
  placesRef,
  reviewed,
  map: { layout, path },
  openedCard,
  ...openers
}: StoriesOnMapProps): JSX.Element => {
  const keptRef = useSteadyMap<MapSpot>(layout, placesRef);
  const { onBlur, showFocused } = useShowFocused(state);

  useTarget(layout, { state, change }, (target) => target);

  const onToggle = (story: number): void => {
    keptRef.current = { story };
    change((before) => toggleStory(before, story));
  };

  const onTogglePath = (story: ReviewStory): void => {
    if (!state.openStories.has(story.number) && !isStoryPicked(state, story)) {
      keptRef.current = { story: story.number };
    }

    change((before) => togglePath(before, story));
  };

  const onGoTo = (piece: Piece): void => {
    change((before) => goTo(before, spotOf(trees, piece)));
  };

  return (
    <BoxesOnMap picked={state.picked} onBlur={onBlur}>
      {layout.stories.map((story) => (
        <StoryBox
          key={story.tree.story.number}
          story={story}
          facts={facts}
          state={state}
          path={path}
          reviewed={reviewed}
          openedCard={openedCard?.card}
          onToggle={onToggle}
          onTogglePath={onTogglePath}
          onGoTo={onGoTo}
          {...openers}
          onFocus={(spot, element) => {
            showFocused(element, boxInFocus(layout, spot));
          }}
          onFocusPath={(element) => {
            showFocused(element, boxOfPathButton(story));
          }}
        />
      ))}
      {path === undefined ? null : <PathOnTop lines={path.lines} size={layout} />}
    </BoxesOnMap>
  );
};
