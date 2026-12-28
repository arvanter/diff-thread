import { useMemo, type JSX, type KeyboardEvent } from 'react';
import type { GroupLineOpener } from '../../code/panel-actions.js';
import type { GroupLink } from '../../model/group-links.js';
import { PickedKind } from '../../model/paths.js';
import type { GroupedFiles } from '../../model/review.js';
import { BoxesOnMap, type OnMapProps } from '../both-maps.js';
import type { MapByGroup } from '../drawn-map.js';
import { MapKind, elementIdOf, pick } from '../map-state.js';
import { FrameKind } from '../pick/frame.js';
import { Glow } from '../pick/glow.js';
import { useLightOfPick } from '../pick/light-of-pick.js';
import { LineLabel } from '../pick/line-label.js';
import { LightOnFrames, LightOnGlow, type MovingLight } from '../pick/moving-light.js';
import {
  isPressedAlone,
  useShowFocused,
  useSteadyMap,
  useTarget,
  type ShownFocus,
} from '../use-map-moves.js';
import { boxInFocus } from '../view.js';
import type { FileActions } from './file-button.js';
import { GroupBox } from './group-box.js';
import type { GroupLayout, PlacedFile, PlacedGroup } from './group-layout.js';
import { lightOnGroups } from './light-on-groups.js';
import { LineStops } from './line-stops.js';
import { LinesOfGroups } from './lines-of-groups.js';
import { Direction, nearestSpot, placesOn } from './nearest-spot.js';
import type { PickOnGroups } from './pick-on-groups.js';

const DIRECTIONS: ReadonlyMap<string, Direction> = new Map([
  ['ArrowLeft', Direction.left],
  ['ArrowRight', Direction.right],
  ['ArrowUp', Direction.up],
  ['ArrowDown', Direction.down],
]);

/** Gives the focus to the nearest box, file or card. Where there is none, the key goes on to the map. */
function goToNearest(layout: GroupLayout, event: KeyboardEvent): void {
  const { key, target } = event;
  const direction = DIRECTIONS.get(key);

  if (direction === undefined || !isPressedAlone(event) || !(target instanceof Element)) {
    return;
  }

  const from = placesOn(layout).find(({ spot }) => elementIdOf(spot) === target.id);
  const next = from && nearestSpot(layout, from.spot, direction);

  if (next !== undefined) {
    event.preventDefault();
    event.stopPropagation();
    document.getElementById(elementIdOf(next))?.focus();
  }
}

interface BehindFileProps {
  file: PlacedFile;
  moving: MovingLight | undefined;
}

const BehindFile = ({ file, moving }: BehindFileProps): JSX.Element => {
  const frame = useMemo(() => ({ place: file, kind: FrameKind.card }), [file]);

  return (
    <>
      <Glow frame={frame} />
      {moving ? <LightOnGlow {...moving} frame={frame} /> : null}
    </>
  );
};

const WordsOnLines = ({ words }: Pick<PickOnGroups, 'words'>): JSX.Element => (
  <>
    {words.map((each) => (
      <LineLabel key={`${String(each.x)} ${String(each.y)}`} {...each} />
    ))}
  </>
);

interface GroupsOnMapProps extends Omit<OnMapProps, 'reviewed' | 'onOpen' | 'onOpenLine'> {
  map: MapByGroup;
  spotOf: GroupedFiles['spotOf'];
  onOpenFile: FileActions['onPress'];
  onOpenLine: GroupLineOpener;
}

interface BoxOnMapProps extends Pick<
  GroupsOnMapProps,
  'map' | 'state' | 'change' | 'onOpenFile' | 'onOpenLine'
> {
  box: PlacedGroup;
  openFile: string | undefined;
  moving: MovingLight | undefined;
  showFocused: ShownFocus['showFocused'];
  onFocusLine: (line: GroupLink | undefined) => void;
}

const BoxOnMap = ({
  box,
  map: { layout, pick: shownPick },
  state,
  change,
  openFile,
  moving,
  showFocused,
  onOpenFile,
  onOpenLine,
  onFocusLine,
}: BoxOnMapProps): JSX.Element => {
  const { group, files } = box;
  const pickedFile = files.find(({ file }) => file === shownPick?.spot?.file);

  return (
    <GroupBox
      id={elementIdOf({ group })}
      fileIdOf={(file) => elementIdOf({ group, file })}
      group={box}
      mode={state.mode}
      openFile={openFile}
      title={{
        onPress: () => {
          change((before) => pick(before, { kind: PickedKind.group, group }));
        },
        onFocus: (_, button) => {
          showFocused(button, boxInFocus(layout, { group }));
        },
      }}
      onPress={onOpenFile}
      onFocus={(file, button) => {
        showFocused(button, boxInFocus(layout, { group, file }));
      }}
      {...shownPick?.looksOf(group)}
      behind={pickedFile && <BehindFile file={pickedFile} moving={moving} />}
      lineStops={
        <LineStops
          box={box}
          lines={layout.lines}
          standingOf={shownPick?.standingOf}
          onPress={onOpenLine}
          onFocus={(end, button) => {
            onFocusLine(button.matches(':focus-visible') ? end.line : undefined);
            showFocused(button, boxInFocus(layout, end));
          }}
          onKey={onFocusLine}
          onBlur={() => {
            onFocusLine(undefined);
          }}
        />
      }
    />
  );
};

export const GroupsOnMap = ({
  map,
  spotOf,
  openedCard,
  placesRef,
  ...actions
}: GroupsOnMapProps): JSX.Element => {
  const { layout, pick: shownPick } = map;
  const { state, change, onOpenLine } = actions;
  const { onBlur, showFocused } = useShowFocused(state, layout);
  const lit = useMemo(() => shownPick && lightOnGroups(layout, shownPick), [layout, shownPick]);

  useSteadyMap(layout, placesRef, { key: MapKind.group, picked: shownPick?.places ?? [] });
  useTarget(layout, { state, change }, ({ card, lineEnd }) => lineEnd ?? spotOf(card));

  const moving = useLightOfPick(lit, state);

  return (
    <BoxesOnMap
      picked={undefined}
      onBlur={onBlur}
      onKeyDown={(event) => {
        goToNearest(layout, event);
      }}
    >
      <LinesOfGroups layout={layout} pick={shownPick} moving={moving} onOpenLine={onOpenLine}>
        {(onFocusLine) => (
          <>
            {layout.groups.map((box) => (
              <BoxOnMap
                key={elementIdOf({ group: box.group })}
                {...actions}
                map={map}
                box={box}
                openFile={spotOf(openedCard?.card)?.file.path}
                moving={moving}
                showFocused={showFocused}
                onFocusLine={onFocusLine}
              />
            ))}
            {moving ? <LightOnFrames {...moving} /> : null}
            {shownPick ? <WordsOnLines words={shownPick.words} /> : null}
          </>
        )}
      </LinesOfGroups>
    </BoxesOnMap>
  );
};
