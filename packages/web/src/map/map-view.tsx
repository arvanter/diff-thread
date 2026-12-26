import { ReactFlow, ReactFlowProvider, ViewportPortal, useViewportStore } from '@xyflow/react';
import type { JSX, KeyboardEvent, ReactNode } from 'react';
import type { AnyLayout } from './both-maps.js';
import type { FolderLevel } from '../model/folders.js';
import type { PageMemory } from '../app/page-memory.js';
import { MAP_ID, clearPicked, type Spot } from './map-state.js';
import { isSecondPress } from '../ui/second-press.js';
import { useKeptInSight, useMapKeys, useMapWindow, useSafariPinch } from './use-map-moves.js';
import { HIGHEST_ZOOM, isTooSmallToRead, lowestZoom, type MapPlace } from './view.js';
import { ZoomTools } from './zoom-tools.js';
import '@xyflow/react/dist/base.css';

interface MapViewProps extends Pick<PageMemory, 'placesRef' | 'change'> {
  /** Absent while the map is by story. */
  level: FolderLevel | undefined;
  layout: AnyLayout;
  /** The card of what is open beside the map, which stays in sight. */
  openedSpot: Spot | undefined;
  /** The id of the text that says how to move and zoom. */
  helpId: string;
  children: ReactNode;
}

function rememberPlace(
  { placesRef, level }: Pick<MapViewProps, 'placesRef' | 'level'>,
  place: MapPlace,
): void {
  const last = placesRef.current.get(level);

  if (last !== undefined) {
    last.place = place;
  }
}

const MapWindow = ({
  level,
  layout,
  placesRef,
  openedSpot,
  helpId,
  change,
  children,
}: MapViewProps): JSX.Element => {
  const window = useMapWindow();
  const onMapKey = useMapKeys();
  const pinchedRef = useSafariPinch();
  const isTiny = useViewportStore(({ transform }) => isTooSmallToRead(transform[2]));

  useKeptInSight(layout, openedSpot, window);

  const onClear = (): void => {
    change(clearPicked);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !event.repeat) {
      onClear();
    }

    onMapKey(event);
  };

  return (
    <div ref={pinchedRef} className="map-view" data-is-tiny={isTiny}>
      <ZoomTools layout={layout} />
      <ReactFlow
        id={MAP_ID}
        aria-label="Map"
        aria-describedby={helpId}
        tabIndex={0}
        minZoom={lowestZoom(layout, window)}
        maxZoom={HIGHEST_ZOOM}
        panOnScroll
        panOnScrollSpeed={1}
        paneDragThreshold={5}
        zoomOnDoubleClick={false}
        disableKeyboardA11y
        deleteKeyCode={null}
        multiSelectionKeyCode={null}
        panActivationKeyCode={null}
        selectionKeyCode={null}
        attributionPosition="bottom-left"
        onKeyDown={onKeyDown}
        onPaneClick={(event) => {
          if (!isSecondPress(event)) {
            onClear();
          }
        }}
        onViewportChange={(place) => {
          rememberPlace({ placesRef, level }, place);
        }}
      >
        <ViewportPortal>{children}</ViewportPortal>
      </ReactFlow>
    </div>
  );
};

export const MapView = (props: MapViewProps): JSX.Element => (
  <ReactFlowProvider>
    <MapWindow {...props} />
  </ReactFlowProvider>
);
