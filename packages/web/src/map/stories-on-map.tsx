import type { JSX } from 'react';
import type { LineOpener } from '../code/panel-actions.js';
import type { Review } from '../model/review.js';
import type { Piece, ReviewStory } from '../model/stories.js';
import type { CardActions } from './card.js';
import type { MapLayout } from './layout.js';
import type { PageMemory } from '../page-memory.js';
import {
  ON_PATH_ID,
  goTo,
  isStoryPicked,
  spotOf,
  togglePath,
  toggleStory,
  type MapSpot,
} from './map-state.js';
import { PathOnTop } from './path-lines.js';
import type { PathOnMap } from './path-on-map.js';
import { StoryBox } from './story-box.js';
import { useShowFocused, useSteadyMap, useTarget } from './use-map-moves.js';
import { boxInFocus, boxOfPathButton } from './view.js';

export interface StoriesOnMapProps
  extends
    Pick<PageMemory, 'state' | 'change' | 'placeRef' | 'reviewed'>,
    Pick<CardActions, 'onOpen'> {
  review: Review;
  layout: MapLayout;
  /** Absent while nothing is followed. */
  path: PathOnMap | undefined;
  /** The card whose code is open beside the map. */
  openedCard: MapSpot | undefined;
  onOpenLine: LineOpener;
}

export const StoriesOnMap = ({
  review: { facts, trees },
  state,
  change,
  placeRef,
  reviewed,
  layout,
  path,
  openedCard,
  ...openers
}: StoriesOnMapProps): JSX.Element => {
  const keptRef = useSteadyMap(layout, placeRef);
  const { onBlur, showFocused } = useShowFocused(state);

  useTarget(layout, { state, change });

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
    <div className="stories" data-picked={state.picked?.kind} onBlur={onBlur}>
      <span id={ON_PATH_ID} hidden>
        On the path
      </span>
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
    </div>
  );
};
