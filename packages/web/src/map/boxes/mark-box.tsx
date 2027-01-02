import { memo, useLayoutEffect, useRef, type JSX } from 'react';
import type { PageMemory } from '../../app/page-memory.js';
import { getChangedPieces, toggleAll, type ReviewedCount } from '../../model/reviewed.js';
import { nameInWords } from '../../text/code-words.js';
import { visible } from '../../text/visible.js';
import { CheckBox, Checked } from '../../ui/check-box.js';
import { STROKE } from '../../ui/values.js';
import { elementIdOf, type CheckBoxSpot } from '../map-state.js';
import { useSameFunction, type ShownFocus } from '../use-map-moves.js';
import { boxInFocus } from '../view.js';
import { placeCheckBox, type PlacedCardInBox } from './file-shapes.js';
import type { GroupLayout } from './group-layout.js';

export interface MarkActions {
  /** Marks what it stands beside, or takes the mark away. */
  onMark: (spot: CheckBoxSpot) => void;
  onFocusMark: (spot: CheckBoxSpot, button: Element) => void;
}

interface MarkBoxProps extends MarkActions, Pick<CheckBoxSpot, 'group' | 'file'> {
  /** Without it, it is the check box of the whole file. */
  card?: PlacedCardInBox;
  checked: Checked;
}

export function getChecked({ count, all }: ReviewedCount): Checked {
  if (count === 0) {
    return Checked.none;
  }

  return count === all ? Checked.all : Checked.some;
}

function getPlaceOnCard(card: PlacedCardInBox): Record<'left' | 'top', number> {
  const { x, y } = placeCheckBox(card, true);

  return { left: x - STROKE.frame, top: y - STROKE.frame };
}

/** Of a card or of an opened file, beside its button. */
export const MarkBox = memo(
  ({ group, file, card, checked, onMark, onFocusMark }: MarkBoxProps): JSX.Element => {
    const code = card?.content.card;
    const spot: CheckBoxSpot = { group, file, ...(code && { card: code }), isCheckBox: true };

    return (
      <CheckBox
        id={elementIdOf(spot)}
        of={code ? nameInWords(code.node.code.symbol) : visible(file.path)}
        checked={checked}
        {...(card && { place: getPlaceOnCard(card) })}
        onPress={() => {
          onMark(spot);
        }}
        onFocus={(button) => {
          onFocusMark(spot, button);
        }}
      />
    );
  },
);

interface MarksOnMap extends MarkActions {
  onBlur: ShownFocus['onBlur'];
}

/** The focus of a check box goes to its file when its box closes, which takes it off the page. */
export function useMarks(
  layout: GroupLayout,
  changeReviewed: PageMemory['changeReviewed'],
  { onBlur, showFocused }: ShownFocus,
): MarksOnMap {
  const focusedRef = useRef<CheckBoxSpot>(undefined);

  useLayoutEffect(() => {
    const { current: spot } = focusedRef;

    if (spot && document.getElementById(elementIdOf(spot)) === null) {
      const { group, file } = spot;

      focusedRef.current = undefined;
      document.getElementById(elementIdOf({ group, file }))?.focus({ preventScroll: true });
    }
  }, [layout]);

  return {
    onMark: useSameFunction((spot) => {
      const pieces = getChangedPieces('card' in spot ? [spot.card] : spot.file.cards);

      changeReviewed((reviewed) => toggleAll(reviewed, pieces));
    }),
    onFocusMark: useSameFunction((spot, button) => {
      focusedRef.current = spot;
      showFocused(button, boxInFocus(layout, spot));
    }),
    onBlur: (event) => {
      onBlur(event);
      focusedRef.current = undefined;
    },
  };
}
