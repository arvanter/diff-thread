import { useState, type JSX, type KeyboardEvent } from 'react';
import type { GroupOrFile } from '../../model/file-groups.js';
import type { PickedLine } from '../../model/paths.js';
import { visible } from '../../text/visible.js';
import { STROKE } from '../../ui/values.js';
import { elementIdOf, type LineSpot } from '../map-state.js';
import { isPressedAlone } from '../use-map-moves.js';
import { endAt, type FileLine, type GroupLine } from './group-layout.js';
import { wholeTitle } from './group-text.js';
import type { Point } from './lane-grid.js';
import { lineLabel } from './line-text.js';
import type { PickOnGroups } from './pick-on-groups.js';

const STEPS: ReadonlyMap<string, number> = new Map([
  ['ArrowDown', 1],
  ['ArrowRight', 1],
  ['ArrowUp', -1],
  ['ArrowLeft', -1],
]);

type Line = PickedLine['line'];

export interface LineStopsProps {
  /** Whose lines they are: a box, or a file in an opened one. */
  of: GroupOrFile;
  /** Its corner, counted as the lines are. */
  corner: Readonly<Point>;
  /** Of the whole map, or of that opened box. */
  lines: readonly (GroupLine | FileLine)[];
  standingOf: PickOnGroups['standingOf'] | undefined;
  onPress: (line: Line, end: LineSpot) => void;
  onFocus: (end: LineSpot, button: Element) => void;
  /** With any key on it: after a press of the mouse the browser shows the focus only then. */
  onKey: (line: Line) => void;
  onBlur: () => void;
}

interface LineStopProps extends Pick<
  LineStopsProps,
  'corner' | 'standingOf' | 'onPress' | 'onBlur'
> {
  end: LineSpot;
  /** Of that end, counted as the corner is. */
  place: Readonly<Point>;
  /** Whether Tab stops at it. */
  isStop: boolean;
  onFocus: (button: Element) => void;
}

const LineStop = ({
  end,
  place,
  corner,
  isStop,
  standingOf,
  onPress,
  onFocus,
  onBlur,
}: LineStopProps): JSX.Element => (
  <button
    type="button"
    id={elementIdOf(end)}
    className="visually-hidden"
    tabIndex={isStop ? 0 : -1}
    aria-label={lineLabel(end.line, standingOf?.(end.line))}
    style={{ left: place.x - corner.x - STROKE.frame, top: place.y - corner.y - STROKE.frame }}
    onClick={() => {
      onPress(end.line, end);
    }}
    onFocus={({ currentTarget }) => {
      onFocus(currentTarget);
    }}
    onBlur={onBlur}
  />
);

/**
 * The lines of a box or a file for the keyboard and for a screen reader. Nobody sees these buttons: the line
 * itself shows which one has the focus.
 */
export const LineStops = ({
  of,
  corner,
  lines,
  standingOf,
  onPress,
  onFocus,
  onKey,
  onBlur,
}: LineStopsProps): JSX.Element | null => {
  const [reached, setReached] = useState<Line>();
  const { group, file } = of;
  const holder = file ?? group;
  const own = lines.filter(({ link }) => link.first === holder || link.second === holder);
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
        document.getElementById(elementIdOf({ ...of, line: next.link }))?.focus();
      }
    }
  };

  return stop === undefined ? null : (
    <div
      role="toolbar"
      aria-label={`Lines of ${file === undefined ? wholeTitle(group) : visible(file.path)}`}
      onKeyDown={goOn}
    >
      {own.map((line) => {
        const end = { ...of, line: line.link };

        return (
          <LineStop
            key={elementIdOf(end)}
            end={end}
            place={endAt(line, holder)}
            corner={corner}
            isStop={line === stop}
            standingOf={standingOf}
            onPress={onPress}
            onFocus={(button) => {
              setReached(line.link);
              onFocus(end, button);
            }}
            onBlur={onBlur}
          />
        );
      })}
    </div>
  );
};
