import type { JSX } from 'react';
import { amountOfLines } from '../text/amounts.js';
import { CodeName } from '../text/code-text.js';
import { kindInWords } from '../text/code-words.js';
import { LineCounts } from '../ui/line-counts.js';
import { codeOf, type CodeRef } from '../model/code-refs.js';
import type { Reviewed } from '../model/reviewed.js';
import type { Piece, ReviewStory } from '../model/stories.js';
import { ReviewedSign } from '../ui/reviewed-sign.js';

interface PieceRowProps {
  code: CodeRef;
  isReviewed: boolean;
  isOpen?: boolean;
  onOpen: () => void;
}

/** Opens a piece of code, from a list of them. */
export const PieceRow = ({
  code,
  isReviewed,
  isOpen = false,
  onOpen,
}: PieceRowProps): JSX.Element => (
  <button type="button" className="row" aria-current={isOpen ? true : undefined} onClick={onOpen}>
    <span className="row-title">
      {isReviewed ? <ReviewedSign /> : null} <CodeName symbol={code.symbol} />{' '}
      <span className="note">
        {kindInWords(code)}
        {isReviewed ? ', reviewed' : null}
      </span>
    </span>{' '}
    {code.piece === undefined ? null : (
      <>
        <LineCounts lines={code.piece.lines} />{' '}
        <span className="visually-hidden">{amountOfLines(code.piece.lines)}</span>
      </>
    )}
  </button>
);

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
              <PieceRow
                code={codeOf(piece)}
                isReviewed={reviewed.has(piece)}
                onOpen={() => {
                  onOpen(piece);
                }}
              />
            </li>
          ))}
        </ol>
      </section>
    ))}
  </>
);
