import type { FactKind } from '@diffthread/core/types';
import { useId, type JSX } from 'react';
import { amount, amountOfLines } from '../amounts.js';
import { nameInWords } from '../code-words.js';
import { LineCounts } from '../line-counts.js';
import { lookupBy } from '../model/collections.js';
import { storyWarnings, type FactGroup } from '../model/facts.js';
import { hasFact } from '../model/map-facts.js';
import type { Piece } from '../model/stories.js';
import { SourceText } from '../source-text.js';
import { StoryWarnings } from '../story-warnings.js';
import {
  SIZE_LINE_HEIGHT,
  TITLE_LINE_HEIGHT,
  cardsWith,
  closedTitle,
  openTitle,
} from './box-text.js';
import { Card } from './card.js';
import type { PlacedStory } from './layout.js';
import { elementIdOf, type MapSpot, type MapState } from './map-state.js';
import { NameLines } from './name-lines.js';
import { StoryLines } from './story-lines.js';

interface StoryProps {
  story: PlacedStory;
  state: MapState;
}

function countCards({ tree }: PlacedStory, kind: FactKind): number {
  return tree.nodes.filter((node) => hasFact(node, kind)).length;
}

const OpenTitle = ({ story: { tree, width } }: Pick<StoryProps, 'story'>): JSX.Element => {
  const { part, lines, whole } = openTitle(tree.story, width);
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
  /** The id of what a closed story says below its title. */
  aboutId: string;
  onToggle: (storyNumber: number) => void;
  onFocus: (spot: MapSpot, element: Element) => void;
}

const StoryTitle = ({ story, aboutId, onToggle, onFocus }: StoryTitleProps): JSX.Element => {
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
        aria-describedby={isOpen ? undefined : aboutId}
        onClick={() => {
          onToggle(number);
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

interface ClosedStoryProps extends StoryProps {
  facts: readonly FactGroup[];
}

const ClosedStory = ({ story, facts, state: { shownFact } }: ClosedStoryProps): JSX.Element => {
  const { pieces, lines } = story.tree.story;
  const warnings = storyWarnings(story.tree.story, facts);

  return (
    <>
      <p className="story-size" style={{ height: SIZE_LINE_HEIGHT }}>
        {shownFact === undefined ? (
          <>
            {amount(pieces.length, 'piece')}, <LineCounts lines={lines} />
            <span className="visually-hidden">{amountOfLines(lines)}</span>
          </>
        ) : (
          cardsWith(shownFact, countCards(story, shownFact))
        )}
      </p>
      {warnings.length === 0 ? null : (
        <ul className="story-warnings">
          <StoryWarnings warnings={warnings} />
        </ul>
      )}
    </>
  );
};

interface OpenStoryProps extends StoryProps {
  onGoTo: (piece: Piece) => void;
  onFocus: (spot: MapSpot, element: Element) => void;
}

const OpenStory = ({ story, state, onGoTo, onFocus }: OpenStoryProps): JSX.Element => {
  const { cards, others, tree } = story;
  const { areOthersShown } = state;
  const linksFrom = lookupBy(areOthersShown ? others : [], ({ from }) => from);

  return (
    <>
      <StoryLines story={story} areOthersShown={areOthersShown} />
      {cards.map((card) => (
        <Card
          key={card.node.id}
          card={card}
          storyNumber={tree.story.number}
          state={state}
          otherLinks={linksFrom(card.node)}
          onGoTo={onGoTo}
          onFocus={onFocus}
        />
      ))}
    </>
  );
};

type StoryBoxProps = OpenStoryProps & ClosedStoryProps & Pick<StoryTitleProps, 'onToggle'>;

export const StoryBox = ({
  story,
  facts,
  state,
  onToggle,
  onGoTo,
  onFocus,
}: StoryBoxProps): JSX.Element => {
  const { isOpen, x, y, width, height } = story;
  const { shownFact } = state;
  const aboutId = useId();

  return (
    <div
      className="story-box"
      data-open={isOpen}
      data-has-fact={
        isOpen || shownFact === undefined ? undefined : countCards(story, shownFact) > 0
      }
      style={{ left: x, top: y, width, height }}
    >
      <StoryTitle story={story} aboutId={aboutId} onToggle={onToggle} onFocus={onFocus} />
      {isOpen ? (
        <OpenStory story={story} state={state} onGoTo={onGoTo} onFocus={onFocus} />
      ) : (
        <div id={aboutId}>
          <ClosedStory story={story} state={state} facts={facts} />
        </div>
      )}
    </div>
  );
};
