import { useRef, type FocusEvent, type JSX } from 'react';
import type { Review } from '../model/review.js';
import type { Piece } from '../model/stories.js';
import type { CardActions } from './card.js';
import type { MapLayout } from './layout.js';
import type { PageMemory } from '../page-memory.js';
import { Arrival, goTo, spotOf, toggleStory, type MapSpot } from './map-state.js';
import { StoryBox } from './story-box.js';
import { useShowBox, useSteadyMap, useTarget } from './use-map-moves.js';
import { boxInFocus } from './view.js';

export interface StoriesOnMapProps
  extends Pick<PageMemory, 'state' | 'change' | 'placeRef'>, Pick<CardActions, 'onOpen'> {
  review: Review;
  layout: MapLayout;
  /** The card whose code is open beside the map. */
  openedSpot: MapSpot | undefined;
}

export const StoriesOnMap = ({
  review: { facts, trees },
  state,
  change,
  placeRef,
  layout,
  openedSpot,
  onOpen,
}: StoriesOnMapProps): JSX.Element => {
  const show = useShowBox();
  const keptRef = useSteadyMap(layout, placeRef);
  const focusedWhenAwayRef = useRef<Element>(undefined);

  useTarget(layout, { state, change });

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
    const isBack = element === focusedWhenAwayRef.current || state.arrival === Arrival.comeBack;

    if (!isBack && element.matches(':focus-visible')) {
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
          openedCard={openedSpot?.card}
          onToggle={onToggle}
          onGoTo={onGoTo}
          onOpen={onOpen}
          onFocus={onFocus}
        />
      ))}
    </div>
  );
};
