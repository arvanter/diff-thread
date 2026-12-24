import { useReactFlow, useViewportStore } from '@xyflow/react';
import type { JSX } from 'react';
import { Tool } from '../tool.js';
import type { MapLayout } from './layout.js';
import { useMapWindow } from './use-map-moves.js';
import { FULL_SIZE, wholeMap } from './view.js';

export const ZoomTools = ({ layout }: { layout: MapLayout }): JSX.Element => {
  const { setViewport, zoomIn, zoomOut, zoomTo } = useReactFlow();
  const window = useMapWindow();
  const zoom = useViewportStore(({ transform }) => `${String(Math.round(transform[2] * 100))}%`);

  return (
    <div role="group" aria-label="Zoom" className="tools map-zoom">
      <Tool name="Zoom out" onPress={() => void zoomOut()}>
        −
      </Tool>
      <Tool name={`Zoom to 100%, now ${zoom}`} onPress={() => void zoomTo(FULL_SIZE)}>
        {zoom}
      </Tool>
      <Tool name="Zoom in" onPress={() => void zoomIn()}>
        +
      </Tool>
      <Tool onPress={() => void setViewport(wholeMap(layout, window))}>Whole map</Tool>
    </div>
  );
};
