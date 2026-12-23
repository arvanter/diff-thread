import { ReactFlow, ReactFlowProvider, ViewportPortal, useViewportStore } from '@xyflow/react';
import type { JSX, KeyboardEvent, ReactNode } from 'react';
import type { MapLayout } from './layout.js';
import type { PageMemory } from '../page-memory.js';
import { MAP_ID, clearPicked, type MapSpot } from './map-state.js';
import { isSecondPress } from '../second-press.js';
import { useKeptInSight, useMapKeys, useMapWindow, useSafariPinch } from './use-map-moves.js';
import { HIGHEST_ZOOM, isTooSmallToRead, lowestZoom } from './view.js';
import { ZoomTools } from './zoom-tools.js';
import '@xyflow/react/dist/base.css';

interface MapViewProps extends Pick<PageMemory, 'placeRef' | 'change'> {
  layout: MapLayout;
  /** The card of what is open beside the map, which stays in sight. */
  openedSpot: MapSpot | undefined;
  /** The id of the text that says how to move and zoom. */
  helpId: string;
  children: ReactNode;
}

const MapWindow = ({
  layout,
  placeRef,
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
          placeRef.current = place;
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
