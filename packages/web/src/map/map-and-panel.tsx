import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type JSX,
  type RefObject,
} from 'react';
import { PanelGrip } from '../code/panel-grip.js';
import type { PageMemory } from '../app/page-memory.js';
import { SPACE, STROKE } from '../ui/values.js';
import type { MapKind } from './map-state.js';
import { IsPanelOpen } from './panel-below.js';

interface MapAndPanelProps extends Pick<PageMemory, 'panelWidthRef'> {
  /** Each has its own tools above it, which take more room or less. */
  kind: MapKind;
  /** Null while the panel is in full screen. */
  map: JSX.Element | null;
  /** Stands on the map, but changes with the panel too, and so is no part of the map. */
  buttonOnMap: JSX.Element | undefined;
  /** Null while it is closed. */
  panel: JSX.Element | null;
}

/** The last width at which what is above the map takes any number of rows, as `app/styles.css` has it. */
const NARROW = 759;

/** Tells the styles how much room there is above the map in a narrow window. */
function measureAbove(map: HTMLElement): void {
  const { top, height } = map.getBoundingClientRect();
  const above = Math.ceil(top + window.scrollY) + SPACE.near;
  const isMeasured = window.innerWidth <= NARROW && height > 0;

  map.style.setProperty('--above-map', isMeasured ? `${String(above)}px` : '');
}

function useRoomAbove(): RefObject<HTMLDivElement | null> {
  const mapRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const map = mapRef.current;

    if (!map?.parentElement) {
      return undefined;
    }

    const watch = new ResizeObserver(() => {
      measureAbove(map);
    });

    watch.observe(map.parentElement);
    measureAbove(map);

    return () => {
      watch.disconnect();
    };
  }, []);

  return mapRef;
}

/** Another width draws neither the map nor the code again. */
export const MapAndPanel = ({
  kind,
  map,
  buttonOnMap,
  panel,
  panelWidthRef,
}: MapAndPanelProps): JSX.Element => {
  const [width, setWidth] = useState(panelWidthRef.current);
  const mapRef = useRoomAbove();

  return (
    <div
      ref={mapRef}
      className="map-and-panel"
      data-map={kind}
      data-is-full={map === null}
      style={{ '--panel-width': `${String(width)}%` } as CSSProperties}
    >
      {map === null ? null : (
        <div className="map-place">
          {buttonOnMap}
          <IsPanelOpen value={panel !== null}>{map}</IsPanelOpen>
        </div>
      )}
      {map === null || panel === null ? null : (
        <PanelGrip
          width={width}
          onResize={(next) => {
            panelWidthRef.current = next;
            setWidth(next);
          }}
        />
      )}
      {panel}
    </div>
  );
};

/** Stands in the place of the map until its room, without the panel, says which boxes start open. */
export const RoomForBoxes = ({
  change,
  groupLayoutOf,
}: Pick<PageMemory, 'change' | 'groupLayoutOf'>): JSX.Element => {
  const roomRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const map = roomRef.current?.closest<HTMLElement>('.map-and-panel');

    if (map) {
      measureAbove(map);
    }

    const width = (map?.clientWidth ?? 0) - 2 * STROKE.frame;
    const height = (roomRef.current?.offsetHeight ?? 0) - 2 * STROKE.frame;
    const openGroups = groupLayoutOf.opensIn(height > 0 ? { width, height } : undefined);

    change((state) => ({ ...state, openGroups }));
  }, []);

  return <div ref={roomRef} style={{ height: 'var(--height)' }} />;
};
