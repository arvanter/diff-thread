import { useId, useRef, type JSX } from 'react';
import type { PageMemory } from '../app/page-memory.js';
import { toggleReviewed } from '../model/reviewed.js';
import type { Piece } from '../model/stories.js';
import { HOW_LONG_MARKS_LAST } from '../text/words.js';
import { CheckBox, Checked } from '../ui/check-box.js';
import { Tooltip } from '../ui/tooltip.js';

export type Marks = Pick<PageMemory, 'reviewed' | 'changeReviewed'>;

interface ReviewedToolProps {
  piece: Piece;
  marks: Marks;
}

export const ReviewedTool = ({
  piece,
  marks: { reviewed, changeReviewed },
}: ReviewedToolProps): JSX.Element => {
  const boxRef = useRef<HTMLButtonElement>(null);
  const noteId = useId();

  return (
    <>
      <CheckBox
        ref={boxRef}
        checked={reviewed.has(piece) ? Checked.all : Checked.none}
        describedBy={noteId}
        onPress={() => {
          changeReviewed((before) => toggleReviewed(before, piece));
        }}
      />
      <span id={noteId} hidden>
        {HOW_LONG_MARKS_LAST}
      </span>
      <Tooltip of={boxRef}>{HOW_LONG_MARKS_LAST}</Tooltip>
    </>
  );
};
