import { ReactFlow, ReactFlowProvider, ViewportPortal, useViewportStore } from '@xyflow/react';
import type { JSX, KeyboardEvent, ReactNode } from 'react';
import type { AnyLayout } from './both-maps.js';
import type { PageMemory } from '../app/page-memory.js';
import { MAP_ID, type MapKey, type Spot } from './map-state.js';
import { isSecondPress } from '../ui/second-press.js';
import { useKeptInSight, useMapKeys, useMapWindow, useSafariPinch } from './use-map-moves.js';
import { HIGHEST_ZOOM, isTooSmallToRead, lowestZoom, type MapPlace } from './view.js';
import { ZoomTools } from './zoom-tools.js';
import '@xyflow/react/dist/base.css';

interface MapViewProps extends Pick<PageMemory, 'placesRef'> {
  mapKey: MapKey;
  layout: AnyLayout;
  /** What stays in sight beside the panel: the card of what is open there, or a box of the line. */
  openedSpot: Spot | undefined;
  /** The id of the text that says how to move and zoom. */
  helpId: string;
  /** Lets go of what is picked; undefined on a map that doesn’t show it. */
  onClear: (() => void) | undefined;
  children: ReactNode;
}

function rememberPlace(
  { placesRef, mapKey }: Pick<MapViewProps, 'placesRef' | 'mapKey'>,
  place: MapPlace,
): void {
  const last = placesRef.current.get(mapKey);

  if (last !== undefined) {
    last.place = place;
  }
}

const MapWindow = ({
  mapKey,
  layout,
  placesRef,
  openedSpot,
  helpId,
  onClear,
  children,
}: MapViewProps): JSX.Element => {
  const window = useMapWindow();
  const onMapKey = useMapKeys();
  const pinchedRef = useSafariPinch();
  const isTiny = useViewportStore(({ transform }) => isTooSmallToRead(transform[2]));

  useKeptInSight(layout, openedSpot, window);

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !event.repeat) {
      onClear?.();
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
            onClear?.();
          }
        }}
        onViewportChange={(place) => {
          rememberPlace({ placesRef, mapKey }, place);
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
