import { useLayoutEffect, type JSX, type KeyboardEvent } from 'react';
import { PickedKind } from '../../model/paths.js';
import type { GroupedFiles } from '../../model/review.js';
import { BoxesOnMap, type OnMapProps } from '../both-maps.js';
import type { MapByGroup } from '../drawn-map.js';
import { MapKind, elementIdOf, pick, type FileSpot } from '../map-state.js';
import { FrameKind } from '../pick/frame.js';
import { Glow } from '../pick/glow.js';
import { LineLabel } from '../pick/line-label.js';
import { isPressedAlone, useShowFocused, useSteadyMap, useTarget } from '../use-map-moves.js';
import { boxInFocus } from '../view.js';
import type { FileActions } from './file-button.js';
import { GroupBox } from './group-box.js';
import type { GroupLayout } from './group-layout.js';
import { LinesOfGroups } from './lines-of-groups.js';
import { Direction, nearestSpot, placesOn } from './nearest-spot.js';

const DIRECTIONS: ReadonlyMap<string, Direction> = new Map([
  ['ArrowLeft', Direction.left],
  ['ArrowRight', Direction.right],
  ['ArrowUp', Direction.up],
  ['ArrowDown', Direction.down],
]);

/** Gives the focus to the nearest box or file. Where there is none, the key goes on to the map. */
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

interface GroupsOnMapProps extends Omit<OnMapProps, 'reviewed' | 'onOpen' | 'onOpenLine'> {
  map: MapByGroup;
  spotOf: GroupedFiles['spotOf'];
  onOpenFile: FileActions['onPress'];
}

/** From the bottom: the glow of a box, the lines, the boxes with their files, and the words on lines. */
export const GroupsOnMap = ({
  state,
  change,
  placesRef,
  map: { layout, pick: shownPick },
  spotOf,
  openedCard,
  onOpenFile,
}: GroupsOnMapProps): JSX.Element => {
  const { onBlur, showFocused } = useShowFocused(state);
  const keptRef = useSteadyMap<FileSpot>(layout, placesRef, MapKind.group);
  const spot = shownPick?.spot;

  useTarget(layout, { state, change }, ({ card }) => spotOf(card));
  useLayoutEffect(() => {
    keptRef.current = spot && { ...spot, isOnlyInSight: true };
  }, [layout, spot]);

  return (
    <BoxesOnMap
      picked={undefined}
      onBlur={onBlur}
      onKeyDown={(event) => {
        goToNearest(layout, event);
      }}
    >
      <LinesOfGroups layout={layout} pick={shownPick} />
      {layout.groups.map((placed) => {
        const { group, files } = placed;
        const id = elementIdOf({ group });
        const pickedFile = files.find(({ file }) => file === spot?.file);

        return (
          <GroupBox
            key={id}
            id={id}
            fileIdOf={(file) => elementIdOf({ group, file })}
            group={placed}
            mode={state.mode}
            openFile={spotOf(openedCard?.card)?.file.path}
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
            behind={pickedFile && <Glow frame={{ place: pickedFile, kind: FrameKind.card }} />}
          />
        );
      })}
      {shownPick?.words.map((words) => (
        <LineLabel key={`${String(words.x)} ${String(words.y)}`} {...words} />
      ))}
    </BoxesOnMap>
  );
};
