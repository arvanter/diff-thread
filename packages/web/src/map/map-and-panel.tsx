import { useState, type CSSProperties, type JSX } from 'react';
import { PanelGrip } from '../code/panel-grip.js';
import type { PageMemory } from '../app/page-memory.js';
import type { MapKind } from './map-state.js';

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

/** Another width draws neither the map nor the code again. */
export const MapAndPanel = ({
  kind,
  map,
  buttonOnMap,
  panel,
  panelWidthRef,
}: MapAndPanelProps): JSX.Element => {
  const [width, setWidth] = useState(panelWidthRef.current);

  return (
    <div
      className="map-and-panel"
      data-map={kind}
      data-is-full={map === null}
      style={{ '--panel-width': `${String(width)}%` } as CSSProperties}
    >
      {map === null ? null : (
        <div className="map-place">
          {buttonOnMap}
          {map}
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
