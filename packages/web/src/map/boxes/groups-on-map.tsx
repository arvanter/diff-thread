import type { JSX, KeyboardEvent } from 'react';
import { linkCount } from '../../model/group-links.js';
import type { GroupedFiles } from '../../model/review.js';
import { BoxesOnMap, type OnMapProps } from '../both-maps.js';
import type { MapByGroup } from '../drawn-map.js';
import { MapKind, elementIdOf, type FileSpot } from '../map-state.js';
import { useShowFocused, useSteadyMap, useTarget } from '../use-map-moves.js';
import { boxInFocus } from '../view.js';
import { BoxLine } from './box-line.js';
import type { FileActions } from './file-button.js';
import { GroupBox } from './group-box.js';
import type { GroupLayout, GroupLine } from './group-layout.js';
import { widthFor } from './line-shape.js';
import { Direction, nearestSpot, placesOn } from './nearest-spot.js';

const keyOf = ({ link: { first, second } }: GroupLine): string =>
  [first, second].map((group) => elementIdOf({ group })).join(' ');

/** Under the boxes. */
const GroupLines = ({ lines, width, height }: GroupLayout): JSX.Element => (
  <svg aria-hidden="true" className="story-lines" width={width} height={height}>
    {lines.map((line) => {
      const { toFirst, toSecond, isOldUse, isThrough } = line.link;

      return (
        <BoxLine
          key={keyOf(line)}
          points={line.points}
          width={widthFor(linkCount(line.link))}
          isStartUsed={toFirst.length > 0}
          isEndUsed={toSecond.length > 0}
          isOldUse={isOldUse}
          isThrough={isThrough}
        />
      );
    })}
  </svg>
);

const DIRECTIONS: ReadonlyMap<string, Direction> = new Map([
  ['ArrowLeft', Direction.left],
  ['ArrowRight', Direction.right],
  ['ArrowUp', Direction.up],
  ['ArrowDown', Direction.down],
]);

/** Gives the focus to the nearest box or file. Where there is none, the key goes on to the map. */
function goToNearest(layout: GroupLayout, event: KeyboardEvent): void {
  const { key, target, ctrlKey, metaKey, altKey } = event;
  const direction = DIRECTIONS.get(key);

  if (direction === undefined || ctrlKey || metaKey || altKey || !(target instanceof Element)) {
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

interface GroupsOnMapProps extends Omit<OnMapProps, 'reviewed' | 'onOpenLine'> {
  map: MapByGroup;
  spotOf: GroupedFiles['spotOf'];
}

export const GroupsOnMap = ({
  state,
  change,
  placesRef,
  map: { layout },
  spotOf,
  openedCard,
  onOpen,
}: GroupsOnMapProps): JSX.Element => {
  const { onBlur, showFocused } = useShowFocused(state);

  useSteadyMap<FileSpot>(layout, placesRef, MapKind.group);
  useTarget(layout, { state, change }, ({ card }) => spotOf(card));

  const onPress: FileActions['onPress'] = ({ cards: [first] }) => {
    if (first !== undefined) {
      const { code, id } = first.node;

      onOpen(code, { story: first.story, card: id });
    }
  };

  return (
    <BoxesOnMap
      picked={undefined}
      onBlur={onBlur}
      onKeyDown={(event) => {
        goToNearest(layout, event);
      }}
    >
      <GroupLines {...layout} />
      {layout.groups.map((placed) => {
        const { group } = placed;
        const id = elementIdOf({ group });

        return (
          <GroupBox
            key={id}
            id={id}
            fileIdOf={(file) => elementIdOf({ group, file })}
            group={placed}
            mode={state.mode}
            openFile={spotOf(openedCard?.card)?.file.path}
            onFocusBox={(box) => {
              showFocused(box, boxInFocus(layout, { group }));
            }}
            onPress={onPress}
            onFocus={(file, button) => {
              showFocused(button, boxInFocus(layout, { group, file }));
            }}
          />
        );
      })}
    </BoxesOnMap>
  );
};
