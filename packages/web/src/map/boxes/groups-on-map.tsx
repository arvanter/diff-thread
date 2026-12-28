import { useMemo, type JSX, type KeyboardEvent } from 'react';
import type { MapActions } from '../../code/panel-actions.js';
import type { GroupSpot } from '../../model/file-groups.js';
import type { GroupLink } from '../../model/group-links.js';
import { PickedKind } from '../../model/paths.js';
import type { PlacedCode } from '../../model/placed-code.js';
import type { GroupedFiles } from '../../model/review.js';
import { BoxesOnMap, type OnMapProps } from '../both-maps.js';
import { spotOfOpened, type MapByGroup } from '../drawn-map.js';
import { Arrival, MapKind, elementIdOf, pick } from '../map-state.js';
import { FrameKind } from '../pick/frame.js';
import { GlowOfPick } from '../pick/glow-of-pick.js';
import { useLightOfPick } from '../pick/light-of-pick.js';
import { LineLabel } from '../pick/line-label.js';
import { LightOnFrames, type MovingLight } from '../pick/moving-light.js';
import {
  isPressedAlone,
  useSameFunction,
  useShowFocused,
  useSteadyMap,
  useTarget,
  type ShownFocus,
} from '../use-map-moves.js';
import { boxInFocus } from '../view.js';
import type { FileActions } from './file-button.js';
import { FilesInBox } from './files-in-box.js';
import { GroupBox } from './group-box.js';
import { isOpenBox, type GroupLayout, type PlacedFile, type PlacedGroup } from './group-layout.js';
import { lightOnGroups } from './light-on-groups.js';
import { LineStops } from './line-stops.js';
import { LinesInBox } from './lines-in-box.js';
import { LinesOfGroups } from './lines-of-groups.js';
import { Direction, nearestSpot, placesOn } from './nearest-spot.js';
import type { LooksOfGroup, PickOnGroups } from './pick-on-groups.js';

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

/** A card stands for itself only while its box is open. */
function pickedPart(pick: PickOnGroups | undefined, isOpen: boolean): Partial<GroupSpot> {
  const { file, card }: Partial<GroupSpot> = pick?.spot ?? {};

  return { ...(file && { file }), ...(isOpen && card && { card }) };
}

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
  onOpenFile: MapActions['onOpenFile'];
  onOpenCardInBox: MapActions['onOpenCardInBox'];
  onOpenLine: MapActions['onOpenGroupLine'];
}

interface BoxOnMapProps extends Pick<
  GroupsOnMapProps,
  'map' | 'state' | 'change' | 'onOpenFile' | 'onOpenCardInBox' | 'onOpenLine'
> {
  box: PlacedGroup;
  /** Whose code the panel shows. */
  opened: GroupSpot | undefined;
  moving: MovingLight | undefined;
  showFocused: ShownFocus['showFocused'];
  onFocusCard: (card: PlacedCode, button: Element) => void;
  onFocusLine: (line: GroupLink | undefined) => void;
}

interface BehindFilesProps extends Pick<BoxOnMapProps, 'box' | 'moving'> {
  looks: LooksOfGroup | undefined;
  /** The file that is picked, or in a closed box the file of the card that is. */
  pickedFile: PlacedFile | undefined;
}

const BehindFiles = ({ box, looks, pickedFile, moving }: BehindFilesProps): JSX.Element => {
  const isOpen = isOpenBox(box);

  return (
    <>
      {pickedFile === undefined ? null : (
        <GlowOfPick
          place={pickedFile}
          kind={isOpen ? FrameKind.box : FrameKind.card}
          moving={moving}
        />
      )}
      {isOpen ? <LinesInBox box={box} looks={looks} moving={moving} /> : null}
      {looks === undefined ? null : <WordsOnLines words={looks.words} />}
    </>
  );
};

const StopsOfBox = ({
  box,
  map: { layout, pick: shownPick },
  showFocused,
  onOpenLine,
  onFocusLine,
}: BoxOnMapProps): JSX.Element => (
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
);

const BoxOnMap = (props: BoxOnMapProps): JSX.Element => {
  const { box, map, state, change, opened, moving, showFocused, onOpenFile } = props;
  const { layout, pick: shownPick } = map;
  const { group, files } = box;
  const isOpen = isOpenBox(box);
  const looks = useMemo(() => shownPick?.looksOf(group), [shownPick, group]);
  const { file: fileOfPick, card: pickedCard } = pickedPart(shownPick, isOpen);
  const pickedFile = pickedCard ? undefined : files.find(({ file }) => file === fileOfPick);
  const ofFiles: FileActions = {
    onPress: onOpenFile,
    onFocus: (file, button) => {
      showFocused(button, boxInFocus(layout, { group, file }));
    },
  };

  return (
    <GroupBox
      id={elementIdOf({ group })}
      fileIdOf={(file) => elementIdOf({ group, file })}
      group={box}
      mode={state.mode}
      openFile={opened?.file.path}
      title={{
        onPress: () => {
          change((before) => pick(before, { kind: PickedKind.group, group }));
        },
        onFocus: (_, button) => {
          showFocused(button, boxInFocus(layout, { group }));
        },
      }}
      {...ofFiles}
      {...looks}
      behind={
        isOpen || pickedFile ? (
          <BehindFiles box={box} looks={looks} pickedFile={pickedFile} moving={moving} />
        ) : undefined
      }
      lineStops={<StopsOfBox {...props} />}
    >
      {isOpen ? (
        <FilesInBox
          box={box}
          looks={looks}
          pickedCard={pickedCard}
          openCard={opened?.card}
          mode={state.mode}
          moving={moving}
          ofCards={{ onPress: props.onOpenCardInBox, onFocus: props.onFocusCard }}
          {...ofFiles}
        />
      ) : undefined}
    </GroupBox>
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

  const onFocusCard = useSameFunction((card: PlacedCode, button: Element) => {
    const spot = spotOf(card.node.id);

    showFocused(button, spot && boxInFocus(layout, spot));
  });

  useSteadyMap(layout, placesRef, { key: MapKind.group, picked: shownPick?.places ?? [] });
  useTarget(layout, { state, change }, ({ card, lineEnd }) => {
    const spot = spotOf(card);

    return lineEnd ?? (state.arrival === Arrival.comeBack ? spotOfOpened(map, spot) : spot);
  });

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
                opened={spotOf(openedCard?.card)}
                moving={moving}
                showFocused={showFocused}
                onFocusCard={onFocusCard}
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
