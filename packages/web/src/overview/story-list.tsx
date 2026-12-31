import type { JSX } from 'react';
import { amountOfLines, amountOfPieces, amountReviewed, storyNumbers } from '../text/amounts.js';
import { CodeName, PlaceText } from '../text/code-text.js';
import { DotLegend } from '../ui/dot-legend.js';
import { Dot } from '../ui/dot.js';
import { MapLink } from '../ui/map-link.js';
import { storyWarnings, type FactGroup } from '../model/facts.js';
import { countReviewed, type Reviewed } from '../model/reviewed.js';
import type { Piece, ReviewStory } from '../model/stories.js';
import { StoryWarnings } from '../ui/story-warnings.js';

const MOST_NAMED_DOTS = 8;

interface DotsProps {
  pieces: readonly Piece[];
  warned: readonly Piece[];
}

const NamedDots = ({ pieces, warned }: DotsProps): JSX.Element => (
  <ol aria-label="Pieces of code" className="named-dots">
    {pieces.map((piece, index) => (
      <li key={index}>
        <span className="dot-cell">
          <Dot lines={piece.lines} isWarned={warned.includes(piece)} />
        </span>
        <CodeName symbol={piece.change.symbol} />
        {warned.includes(piece) ? <span className="visually-hidden">, has a warning</span> : null}
      </li>
    ))}
  </ol>
);

const BareDots = ({ pieces, warned }: DotsProps): JSX.Element => (
  <div className="bare-dots">
    {pieces.map((piece, index) => (
      <Dot key={index} lines={piece.lines} isWarned={warned.includes(piece)} />
    ))}
  </div>
);

function sizeOf({ pieces, lines }: ReviewStory): string {
  const none = `no changed line of ${pieces.length === 1 ? 'its' : 'their'} own`;

  return `${amountOfPieces(pieces.length)}, ${amountOfLines(lines, none)}.`;
}

interface StoryItemProps {
  story: ReviewStory;
  facts: readonly FactGroup[];
  reviewed: Reviewed;
  /** Goes to a story on the map. */
  onOpen: (storyNumber: number) => void;
}

const StoryItem = ({ story, facts, reviewed, onOpen }: StoryItemProps): JSX.Element => {
  const { first, leadsInto, number, pieces, usedBy } = story;
  const warnings = storyWarnings(story, facts);
  const dots = { pieces, warned: warnings.flatMap((warning) => warning.pieces) };

  return (
    <li className="story">
      <h3>
        <MapLink
          onOpen={() => {
            onOpen(number);
          }}
        >
          <span className="visually-hidden">Story</span> {number}{' '}
          <CodeName symbol={first.change.symbol} />
        </MapLink>
      </h3>{' '}
      <PlaceText place={first.place} />
      <p>
        {sizeOf(story)}
        {leadsInto.length === 0 ? null : ` Leads into ${storyNumbers(leadsInto)}.`}
        {usedBy.length === 0 ? null : ` Its code is referenced by ${storyNumbers(usedBy)}.`}
        {reviewed.size === 0 ? null : ` ${amountReviewed(countReviewed(pieces, reviewed))}.`}
      </p>
      {warnings.length === 0 ? null : (
        <ul aria-label="Warnings in this story" className="chips">
          <StoryWarnings warnings={warnings} />
        </ul>
      )}
      {pieces.length > MOST_NAMED_DOTS ? <BareDots {...dots} /> : <NamedDots {...dots} />}
    </li>
  );
};

interface StoryListProps extends Pick<StoryItemProps, 'facts' | 'reviewed' | 'onOpen'> {
  stories: readonly ReviewStory[];
}

export const StoryList = ({ stories, facts, reviewed, onOpen }: StoryListProps): JSX.Element => (
  <section className="story-list">
    <h2>Stories, in reading order</h2>
    {stories.length === 0 ? (
      <p>There are no stories in this change.</p>
    ) : (
      <>
        <p className="note">Pick a story to see it on the map.</p>
        <ul className="legend">
          <DotLegend />
        </ul>
        <ol className="stories">
          {stories.map((story) => (
            <StoryItem
              key={story.number}
              story={story}
              facts={facts}
              reviewed={reviewed}
              onOpen={onOpen}
            />
          ))}
        </ol>
      </>
    )}
  </section>
);
