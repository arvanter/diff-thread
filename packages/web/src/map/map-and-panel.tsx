import { useState, type CSSProperties, type JSX } from 'react';
import { PanelGrip } from '../code/panel-grip.js';
import type { PageMemory } from '../app/page-memory.js';

interface MapAndPanelProps extends Pick<PageMemory, 'panelWidthRef'> {
  /** Null while the panel is in full screen. */
  map: JSX.Element | null;
  /** Null while it is closed. */
  panel: JSX.Element | null;
}

/** Another width draws neither the map nor the code again. */
export const MapAndPanel = ({ map, panel, panelWidthRef }: MapAndPanelProps): JSX.Element => {
  const [width, setWidth] = useState(panelWidthRef.current);

  return (
    <div
      className="map-and-panel"
      data-is-full={map === null}
      style={{ '--panel-width': `${String(width)}%` } as CSSProperties}
    >
      {map}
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
