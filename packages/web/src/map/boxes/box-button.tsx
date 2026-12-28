import type { JSX, RefObject } from 'react';
import type { PageMemory } from '../../app/page-memory.js';
import type { FileGroup } from '../../model/file-groups.js';
import { RoundButton, RoundSign } from '../../ui/round-button.js';
import { STROKE } from '../../ui/values.js';
import {
  comeBack,
  elementIdOf,
  toggleGroup,
  type ButtonSpot,
  type FileSpot,
  type MapState,
} from '../map-state.js';
import { useIsInSight } from '../use-map-moves.js';
import { boxInFocus } from '../view.js';
import { cornerButton } from './box-sizes.js';
import { isOpenBox, type GroupLayout, type PlacedGroup } from './group-layout.js';
import { wholeTitle } from './group-text.js';

/** What can be used to open or close a box. */
export type BoxOpener = ButtonSpot | FileSpot;

function comeBackTo(state: MapState, opener: BoxOpener): MapState {
  const { cards } = 'file' in opener ? opener.file : opener.group;
  const [first] = cards;

  return first === undefined
    ? state
    : comeBack(state, { story: first.story, card: first.node.id, inBoxes: opener });
}

interface ToToggle extends Pick<PageMemory, 'change'> {
  layout: GroupLayout;
  /** What the map keeps in its place once, when its layout changes next. */
  keptRef: RefObject<BoxOpener | undefined>;
}

/**
 * Opens a box, or closes it. Its button stays in its place, or else what was used, whichever is in
 * sight. A file that was used gives the focus to the title that comes in its place.
 */
export function useToggleBox({ layout, keptRef, change }: ToToggle): (opener: BoxOpener) => void {
  const isInSight = useIsInSight(layout);

  return (opener) => {
    const { group } = opener;
    const button: ButtonSpot = { group, isButton: true };
    const kept = [button, opener].find(isInSight);
    const isFile = 'file' in opener;
    const shownOpen = layout.groups.filter(isOpenBox).map((box) => box.group);

    keptRef.current = kept;
    change((state) => {
      const next = toggleGroup(state, group, shownOpen);

      return kept === undefined || isFile ? comeBackTo(next, opener) : next;
    });
  };
}

interface BoxButtonProps {
  box: PlacedGroup;
  layout: GroupLayout;
  onToggle: (button: ButtonSpot) => void;
  showFocused: (button: Element, box: ReturnType<typeof boxInFocus>) => void;
}

function buttonName(group: FileGroup, isOpen: boolean): string {
  return `${isOpen ? 'Close' : 'Open'} ${wholeTitle(group)}`;
}

/** On the upper right corner of a box. */
export const BoxButton = ({ box, layout, onToggle, showFocused }: BoxButtonProps): JSX.Element => {
  const spot: ButtonSpot = { group: box.group, isButton: true };
  const isOpen = isOpenBox(box);
  const { x, y } = cornerButton(box);

  return (
    <RoundButton
      id={elementIdOf(spot)}
      sign={isOpen ? RoundSign.minus : RoundSign.plus}
      name={buttonName(box.group, isOpen)}
      place={{ left: x - box.x - STROKE.frame, top: y - box.y - STROKE.frame }}
      onPress={() => {
        onToggle(spot);
      }}
      onFocus={(button) => {
        showFocused(button, boxInFocus(layout, spot));
      }}
    />
  );
};
