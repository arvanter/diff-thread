import { memo, useId, useRef, type ComponentProps, type JSX } from 'react';
import { CodePanel } from '../code/code-panel.js';
import { useMapActions, type MapActions } from '../code/panel-actions.js';
import { PanelLayout, lineBeside, openStep, type PanelState } from '../code/panel-state.js';
import type { PickedLine } from '../model/paths.js';
import type { Review } from '../model/review.js';
import type { OnMapProps } from './both-maps.js';
import { GroupLegend } from './boxes/group-legend.js';
import { GroupsOnMap } from './boxes/groups-on-map.js';
import { useLinesBehind, type LinesBehind } from './boxes/lines-behind.js';
import { LinesBehindButton } from './boxes/lines-behind-button.js';
import { endFurtherRight, keyOf, spotOnMap, useDrawnMap, type ShownMap } from './drawn-map.js';
import { FoldersOnMap } from './folders-on-map.js';
import { MapAndPanel, RoomForBoxes } from './map-and-panel.js';
import { MapLegend } from './map-legend.js';
import type { PageMemory } from '../app/page-memory.js';
import { MapKind, clearPicked, shownMap, type MapSpot, type MapState } from './map-state.js';
import { MapRow } from './map-row.js';
import { MapToolbar } from './map-toolbar.js';
import { MapView } from './map-view.js';
import type { ShownPath } from './shown-path.js';
import { StoriesOnMap } from './stories-on-map.js';

/** Whether it is asked yet which boxes of files have room to start open. */
function isRoomKnown({ kind }: ShownMap, { openGroups }: MapState): boolean {
  return kind !== MapKind.group || openGroups !== undefined;
}

interface DrawnMapProps
  extends Omit<OnMapProps, 'openedCard'>, Pick<PageMemory, 'groupLayoutOf' | 'changeReviewed'> {
  review: Review;
  map: ShownMap;
  /** The card of what is open beside the map: its code, or a link or a circle there. */
  openedSpot: MapSpot | undefined;
  /** Whose links are listed beside the map, or whose only link is open there. */
  openedLine: PickedLine['line'] | undefined;
  isCodeOpened: boolean;
  onOpenFile: MapActions['onOpenFile'];
  onOpenCardInBox: MapActions['onOpenCardInBox'];
  onOpenGroupLine: MapActions['onOpenGroupLine'];
  helpId: string;
}

/** Drawn again only for what is on the map, and not for every change in the panel. */
const DrawnMap = memo(
  ({
    review,
    map,
    helpId,
    openedSpot,
    openedLine,
    isCodeOpened,
    onOpenFile,
    onOpenCardInBox,
    onOpenGroupLine,
    groupLayoutOf,
    changeReviewed,
    ...props
  }: DrawnMapProps): JSX.Element => {
    if (!isRoomKnown(map, props.state)) {
      return <RoomForBoxes change={props.change} groupLayoutOf={groupLayoutOf} />;
    }

    const { layout } = map;
    const onMap = { ...props, openedCard: isCodeOpened ? openedSpot : undefined };

    return (
      <MapView
        key={map.kind === MapKind.folder ? review.folderLevels.indexOf(map.level) : map.kind}
        mapKey={keyOf(map)}
        layout={layout}
        placesRef={props.placesRef}
        openedSpot={endFurtherRight(map, openedLine) ?? spotOnMap(review, map, openedSpot)}
        helpId={helpId}
        onClear={
          map.kind === MapKind.group && map.pick === undefined
            ? undefined
            : () => {
                props.change(clearPicked);
              }
        }
      >
        {map.kind === MapKind.story ? <StoriesOnMap {...onMap} review={review} map={map} /> : null}
        {map.kind === MapKind.folder ? <FoldersOnMap {...onMap} map={map} /> : null}
        {map.kind === MapKind.group ? (
          <GroupsOnMap
            {...onMap}
            map={map}
            spotOf={review.groupedFiles.spotOf}
            changeReviewed={changeReviewed}
            onOpenFile={onOpenFile}
            onOpenCardInBox={onOpenCardInBox}
            onOpenLine={onOpenGroupLine}
          />
        ) : null}
      </MapView>
    );
  },
);

interface LegendProps extends Omit<ComponentProps<typeof MapLegend>, 'trees' | 'level'> {
  review: Review;
  map: ShownMap;
  state: MapState;
}

const Legend = ({ review, map, state, ...props }: LegendProps): JSX.Element | null => {
  if (!isRoomKnown(map, state)) {
    return null;
  }

  return map.kind === MapKind.group ? (
    <GroupLegend
      layout={map.layout}
      pick={map.pick}
      mode={state.mode}
      hasOpenFile={props.hasOpenedCard}
      helpId={props.helpId}
    />
  ) : (
    <MapLegend trees={review.trees} level={map.level} {...props} />
  );
};

interface StoryMapProps {
  review: Review;
  memory: PageMemory;
}

interface OpenedPanelProps extends StoryMapProps {
  linesBehind: LinesBehind | undefined;
}

const OpenedPanel = ({ review, memory, linesBehind }: OpenedPanelProps): JSX.Element => {
  const { state, panel, change, changePanel, orderPlaceRef, reviewed, changeReviewed } = memory;

  return (
    <CodePanel
      review={review}
      picked={state.picked}
      mapKind={shownMap(state)}
      list={panel.list === undefined ? undefined : linesBehind?.list}
      panel={panel}
      change={change}
      changePanel={changePanel}
      orderPlaceRef={orderPlaceRef}
      reviewed={reviewed}
      changeReviewed={changeReviewed}
    />
  );
};

type OpenedBeside = Pick<DrawnMapProps, 'openedSpot' | 'openedLine' | 'isCodeOpened'>;

function openedBeside(panel: PanelState): OpenedBeside {
  const step = openStep(panel);

  return {
    openedSpot: step?.card,
    openedLine: lineBeside(panel),
    isCodeOpened: step !== undefined && step.circle === undefined,
  };
}

interface AboveMapProps extends OpenedPanelProps {
  map: ShownMap;
  shownPath: ShownPath | undefined;
}

const AboveMap = ({ map, shownPath, linesBehind, ...props }: AboveMapProps): JSX.Element => {
  const isFocusDueRef = useRef(false);

  return map.kind === MapKind.group ? (
    <MapRow map={map} linesBehind={linesBehind} isFocusDueRef={isFocusDueRef} {...props} />
  ) : (
    <MapToolbar map={map} shownPath={shownPath} isFocusDueRef={isFocusDueRef} {...props} />
  );
};

export const StoryMap = ({ review, memory }: StoryMapProps): JSX.Element => {
  const { state, change, placesRef, groupLayoutOf, panel, reviewed } = memory;
  const helpId = useId();
  const { map, shownPath } = useDrawnMap(review, state, groupLayoutOf);
  const opened = openedBeside(panel);
  const actions = useMapActions(review, memory);
  const linesBehind = useLinesBehind(map, actions.onOpenLineFromList);
  const shown = { review, map, state, helpId };
  const isFull = panel.layout === PanelLayout.full;

  return (
    <>
      {isFull ? null : <AboveMap {...{ review, memory, map, shownPath, linesBehind }} />}
      <MapAndPanel
        kind={map.kind}
        panelWidthRef={memory.panelWidthRef}
        map={
          isFull ? null : (
            <DrawnMap
              {...shown}
              groupLayoutOf={groupLayoutOf}
              change={change}
              reviewed={reviewed}
              changeReviewed={memory.changeReviewed}
              placesRef={placesRef}
              {...opened}
              {...actions}
            />
          )
        }
        buttonOnMap={
          linesBehind && <LinesBehindButton memory={memory} count={linesBehind.count} isOnMap />
        }
        panel={
          panel.layout === PanelLayout.closed ? null : (
            <OpenedPanel review={review} memory={memory} linesBehind={linesBehind} />
          )
        }
      />
      {isFull ? null : (
        <Legend
          {...shown}
          shownPath={shownPath}
          hasOpenedCard={opened.isCodeOpened && opened.openedSpot !== undefined}
          hasReviewed={reviewed.size > 0}
        />
      )}
    </>
  );
};
