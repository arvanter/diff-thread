import { useState, type JSX, type KeyboardEvent } from 'react';
import type { FileGroup } from '../../model/file-groups.js';
import type { GroupLink } from '../../model/group-links.js';
import { STROKE } from '../../ui/values.js';
import { elementIdOf, type LineSpot } from '../map-state.js';
import { isPressedAlone } from '../use-map-moves.js';
import { endAt, type GroupLine, type PlacedGroup } from './group-layout.js';
import { wholeTitle } from './group-text.js';
import { lineLabel } from './line-text.js';
import type { PickOnGroups } from './pick-on-groups.js';

const STEPS: ReadonlyMap<string, number> = new Map([
  ['ArrowDown', 1],
  ['ArrowRight', 1],
  ['ArrowUp', -1],
  ['ArrowLeft', -1],
]);

interface LineStopsProps {
  box: PlacedGroup;
  /** Of the whole map. */
  lines: readonly GroupLine[];
  standingOf: PickOnGroups['standingOf'] | undefined;
  onPress: (line: GroupLink, from: FileGroup) => void;
  onFocus: (end: LineSpot, button: Element) => void;
  /** With any key on it: after a press of the mouse the browser shows the focus only then. */
  onKey: (line: GroupLink) => void;
  onBlur: () => void;
}

/**
 * The lines of a box for the keyboard and for a screen reader. Nobody sees these buttons: the line
 * itself shows which one has the focus.
 */
export const LineStops = ({
  box: { group, x, y },
  lines,
  standingOf,
  onPress,
  onFocus,
  onKey,
  onBlur,
}: LineStopsProps): JSX.Element | null => {
  const [reached, setReached] = useState<GroupLink>();
  const own = lines.filter(({ link }) => link.first === group || link.second === group);
  const stop = own.find(({ link }) => link === reached) ?? own[0];

  const goOn = (event: KeyboardEvent): void => {
    const step = STEPS.get(event.key);

    if (stop !== undefined) {
      onKey(stop.link);
    }

    if (stop !== undefined && step !== undefined && isPressedAlone(event)) {
      const next = own[own.indexOf(stop) + step];

      event.preventDefault();
      event.stopPropagation();

      if (next !== undefined) {
        document.getElementById(elementIdOf({ group, line: next.link }))?.focus();
      }
    }
  };

  return stop === undefined ? null : (
    <div role="toolbar" aria-label={`Lines of ${wholeTitle(group)}`} onKeyDown={goOn}>
      {own.map((line) => {
        const { link } = line;
        const end = { group, line: link };
        const place = endAt(line, group);

        return (
          <button
            key={elementIdOf(end)}
            type="button"
            id={elementIdOf(end)}
            className="visually-hidden"
            tabIndex={line === stop ? 0 : -1}
            aria-label={lineLabel(link, standingOf?.(link))}
            style={{ left: place.x - x - STROKE.frame, top: place.y - y - STROKE.frame }}
            onClick={() => {
              onPress(link, group);
            }}
            onFocus={({ currentTarget }) => {
              setReached(link);
              onFocus(end, currentTarget);
            }}
            onBlur={onBlur}
          />
        );
      })}
    </div>
  );
};
