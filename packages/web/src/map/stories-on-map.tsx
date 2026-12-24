import { useRef, type FocusEvent, type JSX } from 'react';
import type { Review } from '../model/review.js';
import type { Piece } from '../model/stories.js';
import type { MapLayout } from './layout.js';
import type { MapMemory } from './map-memory.js';
import { goTo, spotOf, toggleStory, type MapSpot } from './map-state.js';
import { StoryBox } from './story-box.js';
import { useShowBox, useSteadyMap, useTarget } from './use-map-moves.js';
import { boxInFocus } from './view.js';

interface StoriesOnMapProps {
  review: Review;
  map: MapMemory;
  layout: MapLayout;
}

export const StoriesOnMap = ({
  review: { facts, trees },
  map,
  layout,
}: StoriesOnMapProps): JSX.Element => {
  const { state, change } = map;
  const show = useShowBox();
  const keptRef = useSteadyMap(layout, map);
  const focusedWhenAwayRef = useRef<Element>(undefined);

  useTarget(layout, map);

  const onToggle = (story: number): void => {
    keptRef.current = { story };
    change((before) => toggleStory(before, story));
  };

  const onGoTo = (piece: Piece): void => {
    change((before) => goTo(before, spotOf(trees, piece)));
  };

  const onBlur = ({ target }: FocusEvent): void => {
    const isWindowLeft = target === document.activeElement;

    focusedWhenAwayRef.current = isWindowLeft ? target : undefined;
  };

  const onFocus = (spot: MapSpot, element: Element): void => {
    const isWindowBack = element === focusedWhenAwayRef.current;

    if (!isWindowBack && element.matches(':focus-visible')) {
      show(boxInFocus(layout, spot));
    }
  };

  return (
    <div onBlur={onBlur}>
      {layout.stories.map((story) => (
        <StoryBox
          key={story.tree.story.number}
          story={story}
          facts={facts}
          state={state}
          onToggle={onToggle}
          onGoTo={onGoTo}
          onFocus={onFocus}
        />
      ))}
    </div>
  );
};
