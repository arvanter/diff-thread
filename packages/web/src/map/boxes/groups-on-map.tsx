import { useLayoutEffect, useMemo, useState, type JSX, type RefObject } from 'react';
import type { PageMemory } from '../../app/page-memory.js';
import type { MapActions } from '../../code/panel-actions.js';
import type { GroupSpot } from '../../model/file-groups.js';
import { PickedKind, type PickedLine } from '../../model/paths.js';
import type { PlacedCode } from '../../model/placed-code.js';
import type { GroupedFiles } from '../../model/review.js';
import { BoxesOnMap, type OnMapProps } from '../both-maps.js';
import { spotOfOpened, type MapByGroup } from '../drawn-map.js';
import { Arrival, MapKind, elementIdOf, pick, type ButtonSpot } from '../map-state.js';
import { FrameKind } from '../pick/frame.js';
import { GlowOfPick } from '../pick/glow-of-pick.js';
import { useLightOfPick } from '../pick/light-of-pick.js';
import { LineLabel } from '../pick/line-label.js';
import { LightOnFrames, type MovingLight } from '../pick/moving-light.js';
import {
  useSameFunction,
  useShowFocused,
  useSteadyMap,
  useTarget,
  type ShownFocus,
} from '../use-map-moves.js';
import { useMover } from '../movement/mover.js';
import { boxInFocus, type MapPlace } from '../view.js';
import type { FileActions } from './file-button.js';
import { BoxButton, useToggleBox, type BoxOpener } from './box-button.js';
import { FilesInBox } from './files-in-box.js';
import { GroupBox } from './group-box.js';
import { isOpenBox, type PlacedFile, type PlacedGroup } from './group-layout.js';
import { goToNearest, openPicked } from './keys-on-groups.js';
import { lightOnGroups } from './light-on-groups.js';
import { LineStops, type LineStopsProps } from './line-stops.js';
import { LinesInBox, type LinesInBoxProps } from './lines-in-box.js';
import { LinesOfGroups } from './lines-of-groups.js';
import { useMarks, type MarkActions } from './mark-box.js';
import { findShownCard, type LooksOfGroup, type PickOnGroups } from './pick-on-groups.js';

/** The card where it can be seen, and else its file. */
function pickedPart({ layout, pick }: MapByGroup): Partial<Pick<GroupSpot, 'file' | 'card'>> {
  const card = findShownCard(layout, pick?.spot);
  const file = pick?.spot?.file;

  return card ? { card } : { ...(file && { file }) };
}

const WordsOnLines = ({ words }: Pick<PickOnGroups, 'words'>): JSX.Element => (
  <>
    {words.map((each) => (
      <LineLabel key={`${String(each.x)} ${String(each.y)}`} {...each} />
    ))}
  </>
);

interface GroupsOnMapProps
  extends Omit<OnMapProps, 'onOpen' | 'onOpenLine'>, Pick<PageMemory, 'changeReviewed'> {
  map: MapByGroup;
  spotOf: GroupedFiles['spotOf'];
  onOpenFile: MapActions['onOpenFile'];
  onOpenCardInBox: MapActions['onOpenCardInBox'];
  onOpenLine: MapActions['onOpenGroupLine'];
}

interface BoxOnMapProps extends Pick<
  GroupsOnMapProps,
  'map' | 'state' | 'change' | 'reviewed' | 'onOpenFile' | 'onOpenCardInBox' | 'onOpenLine'
> {
  box: PlacedGroup;
  /** Whose code the panel shows. */
  opened: GroupSpot | undefined;
  moving: MovingLight | undefined;
  showFocused: ShownFocus['showFocused'];
  ofMarks: MarkActions;
  onFocusCard: (card: PlacedCode, button: Element) => void;
  onToggle: (button: ButtonSpot) => void;
  onFocusLine: (line: PickedLine['line'] | undefined) => void;
}

interface BehindFilesProps extends LinesInBoxProps {
  /** Also that of a picked card which nothing in a closed box stands for. */
  pickedFile: PlacedFile | undefined;
}

const BehindFiles = ({ pickedFile, ...ofLines }: BehindFilesProps): JSX.Element => {
  const { box, looks, moving } = ofLines;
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
      {isOpen ? <LinesInBox {...ofLines} /> : null}
      {looks === undefined ? null : <WordsOnLines words={looks.words} />}
    </>
  );
};

type StopsProps = Pick<BoxOnMapProps, 'map' | 'showFocused' | 'onOpenLine' | 'onFocusLine'> &
  Pick<LineStopsProps, 'of' | 'corner' | 'lines'>;

const Stops = ({
  map: { layout, pick: shownPick },
  showFocused,
  onOpenLine,
  onFocusLine,
  ...ofLines
}: StopsProps): JSX.Element => (
  <LineStops
    {...ofLines}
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

interface OpenedFilesProps extends FileActions {
  ofBox: BoxOnMapProps;
  looks: LooksOfGroup | undefined;
  pickedCard: PlacedCode | undefined;
  onFocusLine: BoxOnMapProps['onFocusLine'];
}

const OpenedFiles = ({ ofBox, onFocusLine, ...ofFiles }: OpenedFilesProps): JSX.Element => {
  const { box, state, opened, moving } = ofBox;
  const { group, lines = [] } = box;

  return (
    <FilesInBox
      box={box}
      openCard={opened?.card}
      mode={state.mode}
      moving={moving}
      ofCards={{ onPress: ofBox.onOpenCardInBox, onFocus: ofBox.onFocusCard }}
      reviewed={ofBox.reviewed}
      ofMarks={ofBox.ofMarks}
      lineStopsOf={(placed) => (
        <Stops
          {...ofBox}
          of={{ group, file: placed.file }}
          corner={placed}
          lines={lines}
          onFocusLine={onFocusLine}
        />
      )}
      {...ofFiles}
    />
  );
};

const BoxOnMap = (props: BoxOnMapProps): JSX.Element => {
  const { box, map, state, change, opened, moving, showFocused } = props;
  const [focusedInside, setFocusedInside] = useState<PickedLine['line']>();
  const { layout, pick: shownPick } = map;
  const { group, files } = box;
  const isOpen = isOpenBox(box);
  const looks = useMemo(() => shownPick?.looksOf(group), [shownPick, group]);
  const { file: fileOfPick, card: pickedCard } = pickedPart(map);
  const pickedFile = files.find(({ file }) => file === fileOfPick);
  const ofFiles: FileActions = {
    onPress: props.onOpenFile,
    onFocus: useSameFunction((file, button) => {
      showFocused(button, boxInFocus(layout, { group, file }));
    }),
  };

  return (
    <GroupBox
      id={elementIdOf({ group })}
      fileIdOf={(file) => elementIdOf({ group, file })}
      group={box}
      mode={state.mode}
      openFile={opened?.file.path}
      reviewed={props.reviewed}
      {...{ pickedCard, moving }}
      title={{
        onPress: () => {
          change((before) => pick(before, { kind: PickedKind.group, group }));
        },
        onFocus: (_, button) => {
          showFocused(button, boxInFocus(layout, { group }));
        },
      }}
      button={
        <BoxButton box={box} layout={layout} onToggle={props.onToggle} showFocused={showFocused} />
      }
      {...ofFiles}
      {...looks}
      behind={
        isOpen || pickedFile ? (
          <BehindFiles
            {...{ box, looks, pickedFile, moving }}
            focused={focusedInside}
            onOpenLine={props.onOpenLine}
          />
        ) : undefined
      }
      lineStops={<Stops {...props} of={{ group }} corner={box} lines={layout.lines} />}
    >
      {isOpen ? (
        <OpenedFiles
          ofBox={props}
          looks={looks}
          pickedCard={pickedCard}
          onFocusLine={setFocusedInside}
          {...ofFiles}
        />
      ) : undefined}
    </GroupBox>
  );
};

/** What a movement gives back when it is turned around: the map before it, at its place. */
function useTurnBack(
  layout: MapByGroup['layout'],
  { state: { mode, openGroups }, change }: Pick<GroupsOnMapProps, 'state' | 'change'>,
  keptRef: RefObject<BoxOpener | MapPlace | undefined>,
): void {
  const mover = useMover();

  useLayoutEffect(
    () => () => {
      const place = mover.restingPlace();

      mover.turnBack = () => {
        keptRef.current = place;
        change((state) => ({ ...state, mode, ...(openGroups && { openGroups }) }));
      };
    },
    [layout],
  );
}

export const GroupsOnMap = ({
  map,
  spotOf,
  openedCard,
  placesRef,
  changeReviewed,
  ...actions
}: GroupsOnMapProps): JSX.Element => {
  const { layout, pick: shownPick } = map;
  const { state, change, onOpenLine } = actions;
  const ofFocus = useShowFocused(state, layout);
  const { showFocused } = ofFocus;
  const { onBlur, ...ofMarks } = useMarks(layout, changeReviewed, ofFocus);
  const lit = useMemo(() => shownPick && lightOnGroups(layout, shownPick), [layout, shownPick]);

  const onFocusCard = useSameFunction((card: PlacedCode, button: Element) => {
    const spot = spotOf(card.node.id);

    showFocused(button, spot && boxInFocus(layout, spot));
  });

  const keptRef = useSteadyMap<BoxOpener>(layout, placesRef, {
    key: MapKind.group,
    picked: shownPick?.places ?? [],
  });

  useTarget(layout, { state, change }, ({ card, inBoxes }) => {
    const spot = spotOf(card);

    const isBack = state.arrival === Arrival.comeBack || state.arrival === Arrival.stay;

    return inBoxes ?? (isBack ? spotOfOpened(map, spot) : spot);
  });

  useTurnBack(layout, { state, change }, keptRef);

  const moving = useLightOfPick(lit, state);
  const onToggle = useToggleBox({ layout, keptRef, change });
  const ofBoxes = { ...actions, map, moving, showFocused, ofMarks, onFocusCard, onToggle };

  return (
    <BoxesOnMap
      picked={undefined}
      onBlur={onBlur}
      onKeyDown={(event) => {
        openPicked(map, event, onToggle);
        goToNearest(layout, event);
      }}
    >
      <LinesOfGroups layout={layout} pick={shownPick} moving={moving} onOpenLine={onOpenLine}>
        {(onFocusLine) => (
          <>
            {layout.groups.map((box) => (
              <BoxOnMap
                key={elementIdOf({ group: box.group })}
                {...ofBoxes}
                box={box}
                opened={spotOf(openedCard?.card)}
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
