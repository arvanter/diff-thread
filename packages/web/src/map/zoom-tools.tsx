import { useReactFlow, useViewportStore } from '@xyflow/react';
import type { JSX } from 'react';
import { Tool, Tools } from '../ui/tool.js';
import type { Size } from './card-text.js';
import { useMover } from './movement/mover.js';
import { useMapWindow } from './use-map-moves.js';
import { FULL_SIZE, wholeMap } from './view.js';

export const ZoomTools = ({ layout }: { layout: Size }): JSX.Element => {
  const { setViewport, zoomIn, zoomOut, zoomTo } = useReactFlow();
  const { endAll } = useMover();
  const window = useMapWindow();

  const press = (act: () => Promise<boolean>) => (): void => {
    endAll();
    void act();
  };

  const zoom = useViewportStore(({ transform }) => `${String(Math.round(transform[2] * 100))}%`);

  return (
    <Tools title="Zoom" isTitleUnseen>
      <Tool name="Zoom out" onPress={press(async () => zoomOut())}>
        −
      </Tool>
      <Tool name={`Zoom to 100%, now ${zoom}`} onPress={press(async () => zoomTo(FULL_SIZE))}>
        {zoom}
      </Tool>
      <Tool name="Zoom in" onPress={press(async () => zoomIn())}>
        +
      </Tool>
      <Tool onPress={press(async () => setViewport(wholeMap(layout, window)))}>Whole map</Tool>
    </Tools>
  );
};
