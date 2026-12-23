import type { FactKind } from '@diffthread/core/types';
import { useId, type JSX } from 'react';
import { amount, amountOfLines, amountReviewed } from '../amounts.js';
import type { LineOpener } from '../code/panel-actions.js';
import { nameInWords } from '../code-words.js';
import { LineCounts } from '../line-counts.js';
import { lookupBy } from '../model/collections.js';
import { storyWarnings, type FactGroup } from '../model/facts.js';
import { hasFact } from '../model/map-facts.js';
import { countReviewed, isReviewed, type Reviewed } from '../model/reviewed.js';
import type { ReviewStory } from '../model/stories.js';
import { SourceText } from '../source-text.js';
import { StoryWarnings } from '../story-warnings.js';
import {
  PATH_BUTTON_ROOM,
  SIZE_LINE_HEIGHT,
  TITLE_LINE_HEIGHT,
  cardsWith,
  closedTitle,
  openTitle,
  pathButtonPlace,
  whatIsOnPath,
} from './box-text.js';
import { Card, type CardActions } from './card.js';
import type { PlacedStory } from './layout.js';
import { elementIdOf, factMark, isStoryPicked, type MapSpot, type MapState } from './map-state.js';
import { NameLines } from './name-lines.js';
import type { PathOnMap } from './path-on-map.js';
import { isSecondPress } from '../second-press.js';
import { StoryLines } from './story-lines.js';

interface StoryProps {
  story: PlacedStory;
  state: MapState;
  /** Absent while nothing is followed. */
  path: PathOnMap | undefined;
  reviewed: Reviewed;
}

function countCards({ tree }: PlacedStory, kind: FactKind): number {
  return tree.nodes.filter((node) => hasFact(node, kind)).length;
}

const OpenTitle = ({ story: { tree, width } }: Pick<StoryProps, 'story'>): JSX.Element => {
  const { part, lines, whole } = openTitle(tree.story, width - PATH_BUTTON_ROOM);
  const shown = lines.join('');

  return (
    <span className="name-line" {...(shown === whole ? {} : { title: whole })}>
      {part === undefined ? null : <span className="name-part">{part} </span>}
      <SourceText>{shown}</SourceText>
    </span>
  );
};

interface StoryTitleProps {
  story: PlacedStory;
  /** The ids of what else the box says of the story. */
  aboutIds: readonly string[];
  onToggle: (storyNumber: number) => void;
  onFocus: (spot: MapSpot, element: Element) => void;
}

const StoryTitle = ({ story, aboutIds, onToggle, onFocus }: StoryTitleProps): JSX.Element => {
  const { tree, isOpen } = story;
  const { number } = tree.story;
  const spot = { story: number };
  const { part, lines, whole } = closedTitle(tree.story);

  return (
    <h2>
      <button
        type="button"
        id={elementIdOf(spot)}
        aria-expanded={isOpen}
        aria-label={`Story ${String(number)}: ${nameInWords(tree.story.first.change.symbol)}`}
        aria-describedby={aboutIds.length === 0 ? undefined : aboutIds.join(' ')}
        onClick={(event) => {
          if (!isSecondPress(event)) {
            onToggle(number);
          }
        }}
        onFocus={({ currentTarget }) => {
          onFocus(spot, currentTarget);
        }}
      >
        <b>{number}</b>{' '}
        {isOpen ? (
          <OpenTitle story={story} />
        ) : (
          <NameLines part={part} lines={lines} whole={whole} lineHeight={TITLE_LINE_HEIGHT} />
        )}
      </button>
    </h2>
  );
};

interface PathButtonProps extends Pick<StoryProps, 'story' | 'state'> {
  onTogglePath: (story: ReviewStory) => void;
  onFocusPath: (button: Element) => void;
}

const PathButton = ({ story, state, onFocusPath, onTogglePath }: PathButtonProps): JSX.Element => {
  const { tree } = story;

  return (
    <button
      type="button"
      className="path-button"
      style={pathButtonPlace(tree.story, story)}
      aria-pressed={isStoryPicked(state, tree.story)}
      aria-label={`Path of story ${String(tree.story.number)}`}
      onClick={(event) => {
        if (!isSecondPress(event)) {
          onTogglePath(tree.story);
        }
      }}
      onFocus={({ currentTarget }) => {
        onFocusPath(currentTarget);
      }}
    >
      Path
    </button>
  );
};

interface ClosedStoryProps extends Omit<StoryProps, 'reviewed'> {
  facts: readonly FactGroup[];
}

const StorySize = ({
  story,
  state: { shownFact },
  path,
}: Omit<StoryProps, 'reviewed'>): JSX.Element => {
  const { number, pieces, lines } = story.tree.story;

  if (path?.closedStories.has(number) === true) {
    return <>{whatIsOnPath(path.piecesIn.get(number), story.tree)}</>;
  }

  return shownFact === undefined || path !== undefined ? (
    <>
      {amount(pieces.length, 'piece')}, <LineCounts lines={lines} />
      <span className="visually-hidden">{amountOfLines(lines)}</span>
    </>
  ) : (
    <>{cardsWith(shownFact, countCards(story, shownFact))}</>
  );
};

const ClosedStory = ({ facts, ...props }: ClosedStoryProps): JSX.Element => {
  const warnings = storyWarnings(props.story.tree.story, facts);

  return (
    <>
      <p className="story-size" style={{ height: SIZE_LINE_HEIGHT }}>
        <StorySize {...props} />
      </p>
      {warnings.length === 0 ? null : (
        <ul className="story-warnings">
          <StoryWarnings warnings={warnings} />
        </ul>
      )}
    </>
  );
};

interface OpenStoryProps extends StoryProps, CardActions {
  /** The card whose code is open beside the map. */
  openedCard: string | undefined;
  onOpenLine: LineOpener;
}

const OpenStory = (props: OpenStoryProps): JSX.Element => {
  const { story, state, path, reviewed, openedCard, onOpenLine, ...actions } = props;
  const { cards, others, tree } = story;
  const { areOthersShown } = state;
  const linksFrom = lookupBy(areOthersShown ? others : [], ({ from }) => from);

  return (
    <>
      <StoryLines story={story} areOthersShown={areOthersShown} onOpenLine={onOpenLine} />
      {cards.map((card) => (
        <Card
          key={card.node.id}
          card={card}
          storyNumber={tree.story.number}
          state={state}
          isOnPath={path?.cards.has(card.node.id)}
          isOpened={card.node.id === openedCard}
          isReviewed={isReviewed(card.node.code, reviewed)}
          otherLinks={linksFrom(card.node)}
          {...actions}
        />
      ))}
    </>
  );
};

type StoryBoxProps = OpenStoryProps &
  ClosedStoryProps &
  Pick<StoryTitleProps, 'onToggle'> &
  Pick<PathButtonProps, 'onTogglePath' | 'onFocusPath'>;

export const StoryBox = ({
  facts,
  onToggle,
  onTogglePath,
  onFocusPath,
  ...props
}: StoryBoxProps): JSX.Element => {
  const { story, state, path, reviewed, onFocus } = props;
  const { isOpen, x, y, width, height, tree } = story;
  const { shownFact } = state;
  const hasShownFact = shownFact !== undefined && countCards(story, shownFact) > 0;
  const [sizeId, countId] = [useId(), useId()];
  const hasCount = reviewed.size > 0;

  return (
    <div
      className="story-box"
      data-open={isOpen}
      data-has-fact={isOpen ? undefined : factMark(state, hasShownFact)}
      data-is-on-path={isOpen ? undefined : path?.closedStories.has(tree.story.number)}
      style={{ left: x, top: y, width, height }}
    >
      <StoryTitle
        story={story}
        aboutIds={[...(isOpen ? [] : [sizeId]), ...(hasCount ? [countId] : [])]}
        onToggle={onToggle}
        onFocus={onFocus}
      />
      {hasCount ? (
        <p id={countId} className="reviewed-count">
          {amountReviewed(countReviewed(tree.story.pieces, reviewed))}
        </p>
      ) : null}
      <PathButton
        story={story}
        state={state}
        onTogglePath={onTogglePath}
        onFocusPath={onFocusPath}
      />
      {isOpen ? (
        <OpenStory {...props} />
      ) : (
        <div id={sizeId}>
          <ClosedStory story={story} state={state} path={path} facts={facts} />
        </div>
      )}
    </div>
  );
};
