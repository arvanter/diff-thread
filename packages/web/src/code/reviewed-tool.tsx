import { useId, type JSX } from 'react';
import { amountReviewed } from '../text/amounts.js';
import type { Review } from '../model/review.js';
import { countInChange, toggleReviewed } from '../model/reviewed.js';
import type { Piece } from '../model/stories.js';
import type { PageMemory } from '../app/page-memory.js';
import { ReviewedSign } from '../ui/reviewed-sign.js';
import { isSecondPress } from '../ui/second-press.js';
import { Tool } from '../ui/tool.js';

export type Marks = Pick<PageMemory, 'reviewed' | 'changeReviewed'>;

interface ReviewedToolProps {
  review: Review;
  piece: Piece;
  marks: Marks;
}

export const ReviewedTool = ({
  review,
  piece,
  marks: { reviewed, changeReviewed },
}: ReviewedToolProps): JSX.Element => {
  const noteId = useId();

  return (
    <>
      <Tool
        isOn={reviewed.has(piece)}
        describedBy={noteId}
        onPress={(event) => {
          if (!isSecondPress(event)) {
            changeReviewed((before) => toggleReviewed(before, piece));
          }
        }}
      >
        <ReviewedSign /> Mark as reviewed
      </Tool>
      <p id={noteId} className="note tool-words">
        {amountReviewed(countInChange(review, reviewed))}. Marks last until this page is closed or
        loaded again.
      </p>
    </>
  );
};
