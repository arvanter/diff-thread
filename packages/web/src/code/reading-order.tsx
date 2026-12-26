import type { JSX } from 'react';
import { amountOfLines } from '../text/amounts.js';
import { CodeName } from '../text/code-text.js';
import { LineCounts } from '../ui/line-counts.js';
import type { Reviewed } from '../model/reviewed.js';
import type { Piece, ReviewStory } from '../model/stories.js';
import { ReviewedSign } from '../ui/reviewed-sign.js';
import { CHANGE_WORDS, SYMBOL_WORDS } from '../text/words.js';

interface ReadingOrderProps {
  stories: readonly ReviewStory[];
  reviewed: Reviewed;
  onOpen: (piece: Piece) => void;
}

/** Every changed piece, story by story. */
export const ReadingOrder = ({ stories, reviewed, onOpen }: ReadingOrderProps): JSX.Element => (
  <>
    {stories.map(({ number, pieces }) => (
      <section key={number} className="order-of-story">
        <h3>Story {number}</h3>
        <ol>
          {pieces.map((piece, index) => (
            <li key={index} data-now={index}>
              <button
                type="button"
                className="row"
                onClick={() => {
                  onOpen(piece);
                }}
              >
                <span className="row-title">
                  {reviewed.has(piece) ? <ReviewedSign /> : null}{' '}
                  <CodeName symbol={piece.change.symbol} />{' '}
                  <span className="note">
                    {SYMBOL_WORDS[piece.change.kind]}, {CHANGE_WORDS[piece.change.change]}
                    {reviewed.has(piece) ? ', reviewed' : null}
                  </span>
                </span>{' '}
                <LineCounts lines={piece.lines} />{' '}
                <span className="visually-hidden">{amountOfLines(piece.lines)}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    ))}
  </>
);
