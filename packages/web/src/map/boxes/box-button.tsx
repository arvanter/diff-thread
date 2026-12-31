import type { JSX, RefObject } from 'react';
import type { PageMemory } from '../../app/page-memory.js';
import type { FileGroup } from '../../model/file-groups.js';
import { RoundButton, RoundSign } from '../../ui/round-button.js';
import { STROKE } from '../../ui/values.js';
import {
  comeBack,
  elementIdOf,
  stayAt,
  toggleGroup,
  type ButtonSpot,
  type FileSpot,
  type MapTarget,
} from '../map-state.js';
import { useIsInSight } from '../use-map-moves.js';
import { boxInFocus, type MapPlace } from '../view.js';
import { cornerButton } from './box-sizes.js';
import { isOpenBox, type GroupLayout, type PlacedGroup } from './group-layout.js';
import { wholeTitle } from './group-text.js';

/** What can be used to open or close a box. */
export type BoxOpener = ButtonSpot | FileSpot;

function targetOf(opener: BoxOpener): MapTarget | undefined {
  const [first] = ('file' in opener ? opener.file : opener.group).cards;

  return first && { story: first.story, card: first.node.id, inBoxes: opener };
}

interface ToToggle extends Pick<PageMemory, 'change'> {
  layout: GroupLayout;
  /** What the map keeps in its place once, when its layout changes next. */
  keptRef: RefObject<BoxOpener | MapPlace | undefined>;
}

/**
 * Opens a box, or closes it. What stays in its place is the title, or after a file was used that
 * file. When that is out of sight, it is the button. A file gives the focus to the title that comes
 * in its place.
 */
export function useToggleBox({ layout, keptRef, change }: ToToggle): (opener: BoxOpener) => void {
  const isInSight = useIsInSight(layout);

  return (opener) => {
    const { group } = opener;
    const button: ButtonSpot = { group, isButton: true };
    const isFile = 'file' in opener;
    const kept = [isFile ? opener : { group }, button].find(isInSight);
    const target = isFile || kept === undefined ? targetOf(opener) : undefined;
    const giveFocus = kept === opener ? stayAt : comeBack;
    const shownOpen = layout.groups.filter(isOpenBox).map((box) => box.group);

    keptRef.current = kept;
    change((state) => {
      const next = toggleGroup(state, group, shownOpen);

      return target ? giveFocus(next, target) : next;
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
