import type { JSX } from 'react';
import { amount, amountOfLines, amountOfPieces, storyNumbers } from './amounts.js';
import { CodeName, PlaceText } from './code-text.js';
import { Dot } from './dot.js';
import { storyWarnings, type FactGroup } from './model/facts.js';
import type { Piece, ReviewStory } from './model/stories.js';
import { FACT_WORDS } from './words.js';

const MOST_NAMED_DOTS = 8;

const Legend = (): JSX.Element => (
  <ul className="legend">
    <li>
      <Dot lines={{ added: 3, removed: 0 }} /> Changed code
    </li>
    <li>
      <Dot lines={{ added: 3, removed: 0 }} isWarned /> Changed code with a warning
    </li>
    <li>
      <Dot lines={{ added: 0, removed: 0 }} /> <Dot lines={{ added: 8, removed: 0 }} /> Bigger means
      more changed lines
    </li>
  </ul>
);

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
}

const StoryItem = ({ story, facts }: StoryItemProps): JSX.Element => {
  const { first, leadsInto, number, pieces, usedBy } = story;
  const warnings = storyWarnings(story, facts);
  const dots = { pieces, warned: warnings.flatMap((warning) => warning.pieces) };

  return (
    <li className="story">
      <h3>
        <span className="visually-hidden">Story </span>
        {number} <CodeName symbol={first.change.symbol} />
      </h3>{' '}
      <PlaceText place={first.place} />
      <p>
        {sizeOf(story)}
        {leadsInto.length === 0 ? null : ` Leads into ${storyNumbers(leadsInto)}.`}
        {usedBy.length === 0 ? null : ` Its code is used by ${storyNumbers(usedBy)}.`}
      </p>
      {warnings.length === 0 ? null : (
        <ul aria-label="Warnings in this story" className="chips">
          {warnings.map(({ kind, pieces: { length } }) => (
            <li key={kind}>{`${FACT_WORDS[kind].title}: ${amount(length, 'piece')}`}</li>
          ))}
        </ul>
      )}
      {pieces.length > MOST_NAMED_DOTS ? <BareDots {...dots} /> : <NamedDots {...dots} />}
    </li>
  );
};

interface StoryListProps {
  stories: readonly ReviewStory[];
  facts: readonly FactGroup[];
}

export const StoryList = ({ stories, facts }: StoryListProps): JSX.Element => (
  <section className="story-list">
    <h2>Stories, in reading order</h2>
    {stories.length === 0 ? (
      <p>There are no stories in this change.</p>
    ) : (
      <>
        <Legend />
        <ol className="stories">
          {stories.map((story) => (
            <StoryItem key={story.number} story={story} facts={facts} />
          ))}
        </ol>
      </>
    )}
  </section>
);
