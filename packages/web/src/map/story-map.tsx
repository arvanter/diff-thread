import { memo, useId, type ComponentProps, type JSX } from 'react';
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
import type { CardMode } from './card-text.js';
import { boxFurtherRight, keyOf, spotOnMap, useDrawnMap, type ShownMap } from './drawn-map.js';
import { FoldersOnMap } from './folders-on-map.js';
import { MapAndPanel } from './map-and-panel.js';
import { MapLegend } from './map-legend.js';
import type { PageMemory } from '../app/page-memory.js';
import { MapKind, clearPicked, shownMap, type MapSpot } from './map-state.js';
import { MapToolbar } from './map-toolbar.js';
import { MapView } from './map-view.js';
import { StoriesOnMap } from './stories-on-map.js';

interface DrawnMapProps extends Omit<OnMapProps, 'openedCard'> {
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
    ...props
  }: DrawnMapProps): JSX.Element => {
    const { layout } = map;
    const onMap = { ...props, openedCard: isCodeOpened ? openedSpot : undefined };

    return (
      <MapView
        key={map.kind === MapKind.folder ? review.folderLevels.indexOf(map.level) : map.kind}
        mapKey={keyOf(map)}
        layout={layout}
        placesRef={props.placesRef}
        openedSpot={boxFurtherRight(map, openedLine) ?? spotOnMap(review, map, openedSpot)}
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
  mode: CardMode;
}

const Legend = ({ review, map, mode, ...props }: LegendProps): JSX.Element =>
  map.kind === MapKind.group ? (
    <GroupLegend
      layout={map.layout}
      pick={map.pick}
      mode={mode}
      hasOpenFile={props.hasOpenedCard}
      helpId={props.helpId}
    />
  ) : (
    <MapLegend trees={review.trees} level={map.level} {...props} />
  );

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

export const StoryMap = ({ review, memory }: StoryMapProps): JSX.Element => {
  const { state, change, placesRef, groupLayoutOf, panel, reviewed } = memory;
  const helpId = useId();
  const { map, shownPath } = useDrawnMap(review, state, groupLayoutOf);
  const opened = openedBeside(panel);
  const actions = useMapActions(review, memory);
  const linesBehind = useLinesBehind(map, actions.onOpenLineFromList);
  const isFull = panel.layout === PanelLayout.full;

  return (
    <>
      {isFull ? null : (
        <MapToolbar
          review={review}
          memory={memory}
          shownPath={shownPath}
          pick={map.pick}
          linesBehind={linesBehind}
        />
      )}
      <MapAndPanel
        kind={map.kind}
        panelWidthRef={memory.panelWidthRef}
        map={
          isFull ? null : (
            <DrawnMap
              review={review}
              map={map}
              state={state}
              change={change}
              reviewed={reviewed}
              placesRef={placesRef}
              {...opened}
              {...actions}
              helpId={helpId}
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
          review={review}
          map={map}
          mode={state.mode}
          shownPath={shownPath}
          hasOpenedCard={opened.isCodeOpened && opened.openedSpot !== undefined}
          hasReviewed={reviewed.size > 0}
          helpId={helpId}
        />
      )}
    </>
  );
};
