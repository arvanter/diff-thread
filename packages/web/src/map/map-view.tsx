import { ReactFlow, ReactFlowProvider, ViewportPortal } from '@xyflow/react';
import type { JSX, ReactNode } from 'react';
import type { MapLayout } from './layout.js';
import type { PageMemory } from '../page-memory.js';
import type { MapSpot } from './map-state.js';
import { useKeptInSight, useMapKeys, useMapWindow, useSafariPinch } from './use-map-moves.js';
import { HIGHEST_ZOOM, lowestZoom } from './view.js';
import { ZoomTools } from './zoom-tools.js';
import '@xyflow/react/dist/base.css';

interface MapViewProps extends Pick<PageMemory, 'placeRef'> {
  layout: MapLayout;
  /** The card whose code is open beside the map. */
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
  children,
}: MapViewProps): JSX.Element => {
  const window = useMapWindow();
  const onKeyDown = useMapKeys();
  const pinchedRef = useSafariPinch();

  useKeptInSight(layout, openedSpot, window);

  return (
    <div ref={pinchedRef} className="map-view">
      <ZoomTools layout={layout} />
      <ReactFlow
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
