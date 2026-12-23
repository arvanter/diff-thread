import { useReactFlow, useViewportStore } from '@xyflow/react';
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import type { Size } from './card-text.js';
import type { Box, MapLayout } from './layout.js';
import type { MapMemory } from './map-memory.js';
import { arrive, elementIdOf, type MapSpot } from './map-state.js';
import {
  FULL_SIZE,
  boxInFocus,
  boxOfSpot,
  boxToShow,
  bringIntoView,
  firstView,
  isOutOfSight,
  placeAfter,
} from './view.js';

const STEP = 80;
const ZOOM_TOOLS_HEIGHT = 48;

export function useMapWindow(): Size {
  return {
    width: useViewportStore(({ width }) => width),
    height: useViewportStore(({ height }) => height),
  };
}

export function useMapKeys(): (event: KeyboardEvent) => void {
  const { getViewport, setViewport, zoomIn, zoomOut, zoomTo } = useReactFlow();

  const moveBy = (x: number, y: number) => async () => {
    const place = getViewport();

    return setViewport({ ...place, x: place.x + x, y: place.y + y });
  };

  const actions = new Map([
    ['ArrowLeft', moveBy(STEP, 0)],
    ['ArrowRight', moveBy(-STEP, 0)],
    ['ArrowUp', moveBy(0, STEP)],
    ['ArrowDown', moveBy(0, -STEP)],
    ['+', async () => zoomIn()],
    ['=', async () => zoomIn()],
    ['-', async () => zoomOut()],
    ['0', async () => zoomTo(FULL_SIZE)],
  ]);

  return (event) => {
    const act = actions.get(event.key);

    if (act !== undefined && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      void act();
    }
  };
}

function scaleOf(event: Event): number {
  return 'scale' in event && typeof event.scale === 'number' ? event.scale : 1;
}

/**
 * Zooms the element of the ref it returns with a pinch in Safari, which has events of its own for
 * that. In other browsers a pinch is scrolling with Ctrl, which the library follows.
 */
export function useSafariPinch(): RefObject<HTMLDivElement | null> {
  const { getZoom, zoomTo } = useReactFlow();
  const mapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const map = mapRef.current;
    let zoomAtStart = FULL_SIZE;

    const onStart = (event: Event): void => {
      event.preventDefault();
      zoomAtStart = getZoom();
    };

    const onChange = (event: Event): void => {
      event.preventDefault();
      void zoomTo(zoomAtStart * scaleOf(event));
    };

    map?.addEventListener('gesturestart', onStart);
    map?.addEventListener('gesturechange', onChange);

    return () => {
      map?.removeEventListener('gesturestart', onStart);
      map?.removeEventListener('gesturechange', onChange);
    };
  }, []);

  return mapRef;
}

/** Moves the map as little as it takes to see a box on it, above the zoom buttons. */
export function useShowBox(): (box: Box | undefined) => void {
  const { getViewport, setViewport } = useReactFlow();
  const { width, height } = useMapWindow();

  return (box) => {
    if (box !== undefined) {
      const window = { width, height: height - ZOOM_TOOLS_HEIGHT };

      void setViewport(bringIntoView(getViewport(), box, window));
    }
  };
}

/**
 * Keeps the map steady on the screen when `layout` changes, as `placeAfter` says. The spot in the
 * ref it returns is kept once, and comes into view when it was out of sight.
 */
export function useSteadyMap(
  layout: MapLayout,
  { placeRef }: MapMemory,
): RefObject<MapSpot | undefined> {
  const { getViewport, setViewport } = useReactFlow();
  const show = useShowBox();
  const window = useMapWindow();
  const drawnRef = useRef<MapLayout>(undefined);
  const keptRef = useRef<MapSpot>(undefined);

  useLayoutEffect(() => {
    const before = drawnRef.current;
    const kept = keptRef.current;
    const title = kept && boxOfSpot(layout, kept);

    void setViewport(
      before === undefined
        ? (placeRef.current ?? firstView(layout, window))
        : placeAfter({ place: getViewport(), window, before, after: layout }, kept),
    );

    if (kept && title && isOutOfSight(title, getViewport(), window)) {
      show(boxInFocus(layout, kept));
    }

    drawnRef.current = layout;
    keptRef.current = undefined;
  }, [layout]);

  return keptRef;
}

/** Takes the reviewer to the spot the map still has to go to, once that is drawn. */
export function useTarget(layout: MapLayout, { state: { target }, change }: MapMemory): void {
  const show = useShowBox();

  useLayoutEffect(() => {
    if (target !== undefined) {
      show(boxToShow(layout, target));
      document.getElementById(elementIdOf(target))?.focus();
      change(arrive);
    }
  }, [target]);
}
