import {
  ReactFlow,
  ReactFlowProvider,
  ViewportPortal,
  useViewportStore,
  type ReactFlowProps,
} from '@xyflow/react';
import { useContext, useLayoutEffect, type JSX, type KeyboardEvent, type ReactNode } from 'react';
import type { AnyLayout } from './both-maps.js';
import type { PageMemory } from '../app/page-memory.js';
import { MAP_ID, type MapKey, type Spot } from './map-state.js';
import { MovementLayer } from './movement/movement-layer.js';
import { MoverContext, useMover, useNewMover } from './movement/mover.js';
import { press, usePressesOnTheWay, type PressHandlers } from './movement/presses-on-the-way.js';
import { IsPanelOpen } from './panel-below.js';
import { isSecondPress } from '../ui/second-press.js';
import {
  useIsInSight,
  useKeptInSight,
  useMapKeys,
  useMapWindow,
  useSafariPinch,
  useShowBox,
} from './use-map-moves.js';
import { HIGHEST_ZOOM, boxInFocus, isTooSmallToRead, lowestZoom, moveIntoView } from './view.js';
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

/** For when the reviewer comes back to this map. What moves on it ends when they leave. */
function useRememberedPlace({
  placesRef,
  mapKey,
}: Pick<MapViewProps, 'placesRef' | 'mapKey'>): void {
  const { restingPlace, endAll } = useMover();

  useLayoutEffect(
    () => () => {
      const last = placesRef.current.get(mapKey);

      if (last !== undefined) {
        last.place = restingPlace();
      }

      endAll();
    },
    [mapKey],
  );
}

type WhileMoving = PressHandlers & Required<Pick<ReactFlowProps, 'onMove' | 'onMoveStart'>>;

/** The reviewer who moves the map ends what is seen moving, and one who presses it gets what they see. */
function useWhileMoving({
  layout,
  onClear,
}: Pick<MapViewProps, 'layout' | 'onClear'>): WhileMoving {
  const { endAll } = useMover();
  const isInSight = useIsInSight(layout);
  const show = useShowBox(layout);

  /** While the button is down, each step of a slide comes with the press as its event. */
  const onMove: WhileMoving['onMove'] = (event) => {
    if (event !== null && event.type !== 'mousedown') {
      endAll();
    }
  };

  const presses = usePressesOnTheWay((seen) => {
    if (seen === undefined) {
      onClear?.();

      return;
    }

    if (!isInSight(seen)) {
      show(boxInFocus(layout, seen), { move: moveIntoView });
    }

    press(seen);
  });

  return { onMove, onMoveStart: onMove, ...presses };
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
  const isPanelOpen = useContext(IsPanelOpen);
  const onMapKey = useMapKeys();
  const pinchedRef = useSafariPinch();
  const isTiny = useViewportStore(({ transform }) => isTooSmallToRead(transform[2]));

  const whileMoving = useWhileMoving({ layout, onClear });

  useKeptInSight(layout, { spot: openedSpot, window, isPanelOpen });
  useRememberedPlace({ placesRef, mapKey });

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
        {...whileMoving}
      >
        <ViewportPortal>{children}</ViewportPortal>
        <MovementLayer layout={layout} />
      </ReactFlow>
    </div>
  );
};

const MapWithMover = (props: MapViewProps): JSX.Element => (
  <MoverContext value={useNewMover()}>
    <MapWindow {...props} />
  </MoverContext>
);

export const MapView = (props: MapViewProps): JSX.Element => (
  <ReactFlowProvider>
    <MapWithMover {...props} />
  </ReactFlowProvider>
);
