import {
  useOnViewportChange,
  useReactFlow,
  useReactFlowStoreApi,
  useViewportStore,
  type Viewport,
} from '@xyflow/react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import type { Size } from './card-text.js';
import type { AnyLayout } from './both-maps.js';
import type { GroupLayout } from './boxes/group-layout.js';
import type { Box } from './layout.js';
import type { PageMemory } from '../app/page-memory.js';
import { PRESS, SPACE } from '../ui/values.js';
import {
  Arrival,
  MapKind,
  arrive,
  elementIdOf,
  spotsFrom,
  type MapKey,
  type MapState,
  type MapTarget,
  type Spot,
} from './map-state.js';
import { useIsPanelBelow } from './panel-below.js';
import {
  FULL_SIZE,
  boxInFocus,
  boxOfSpot,
  boxToShow,
  bringIntoView,
  firstView,
  isOutOfSight,
  linesWithoutWay,
  moveIntoView,
  partInSight,
  placeToSee,
  placeAfter,
  type MapMove,
} from './view.js';

const STEP = 80;
const ZOOM_TOOLS_HEIGHT = PRESS.press + SPACE.inside;

/** The size of the map on the screen, for what is drawn again with every other size. */
export function useMapWindow(): Size {
  return {
    width: useViewportStore(({ width }) => width),
    height: useViewportStore(({ height }) => height),
  };
}

/**
 * The zoom at which the map rests, and undefined from the first step of a zoom until the map rests
 * again. Another `shown` takes the zoom of that moment. Call it after the hooks that place the map,
 * or it has the zoom from before that.
 */
export function useRestingZoom(shown: unknown): number | undefined {
  const { getZoom } = useReactFlow();
  const [restingZoom, setRestingZoom] = useState<number | undefined>(getZoom);
  const onChange = useCallback(({ zoom }: Viewport) => {
    setRestingZoom((resting) => (resting === zoom ? resting : undefined));
  }, []);

  const onEnd = useCallback(({ zoom }: Viewport) => {
    if (zoom === getZoom()) {
      setRestingZoom(zoom);
    }
  }, []);

  useOnViewportChange({ onChange, onEnd });
  useLayoutEffect(() => {
    setRestingZoom(getZoom());
  }, [shown]);

  return restingZoom;
}

/**
 * Measures the map without its frame, as the library does, but at the moment it is asked to: the
 * library knows a new size only after it was drawn.
 */
function useMeasure(): () => Size {
  const { optionsStore, viewportStore } = useReactFlowStoreApi();

  return () => {
    const { clientWidth = 0, clientHeight = 0 } = optionsStore.getState().domNode ?? {};
    const { width, height } = viewportStore.getState();

    return clientWidth > 0 && clientHeight > 0
      ? { width: clientWidth, height: clientHeight }
      : { width, height };
  };
}

export function isPressedAlone({ ctrlKey, metaKey, altKey }: KeyboardEvent): boolean {
  return !ctrlKey && !metaKey && !altKey;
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

    if (act !== undefined && isPressedAlone(event)) {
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

/** Moves the map as little as it takes to see a box on it, above the buttons at its lower edge. */
export function useShowBox(
  layout: AnyLayout | undefined,
): (box: Box | undefined, move?: typeof bringIntoView) => void {
  const { getViewport, setViewport } = useReactFlow();
  const measure = useMeasure();
  const isPanelBelow = useIsPanelBelow();

  return (box, move = bringIntoView) => {
    if (box !== undefined) {
      const { width, height } = measure();

      const window = {
        width,
        height: height - ZOOM_TOOLS_HEIGHT,
        hasListButton: !isPanelBelow && linesWithoutWay(layout).length > 0,
      };

      void setViewport(move(getViewport(), box, window));
    }
  };
}

/** Says whether any of a spot can be seen now, or of the title of a box of files any of its name. */
export function useIsInSight(layout: AnyLayout): (spot: Spot) => boolean {
  const { getViewport } = useReactFlow();
  const measure = useMeasure();

  return (spot) => {
    const box = placeToSee(layout, spot);

    return box !== undefined && !isOutOfSight(box, getViewport(), measure());
  };
}

interface MapToKeep {
  key?: MapKey;
  /** The first of them that is in sight stays where it is too. */
  picked?: readonly Spot[];
}

function firstInSight(spots: readonly Spot[], move: MapMove): Spot | undefined {
  return spots.flatMap((spot) => partInSight(spot, move) ?? [])[0];
}

/**
 * Keeps the map steady on the screen when `layout` changes, as `placeAfter` says. The spot in the
 * ref it returns is kept once, and comes into view when it was out of sight, with boxes of files at
 * the zoom that the map has.
 */
export function useSteadyMap<Kept extends Spot>(
  layout: AnyLayout,
  placesRef: PageMemory['placesRef'],
  { key, picked = [] }: MapToKeep = {},
): RefObject<Kept | undefined> {
  const { getViewport, setViewport } = useReactFlow();
  const show = useShowBox(layout);
  const measure = useMeasure();
  const isDrawnRef = useRef(false);
  const keptRef = useRef<Kept>(undefined);

  useLayoutEffect(() => {
    const window = measure();
    const last = placesRef.current.get(key);
    const asked = keptRef.current;
    const title = asked && boxOfSpot(layout, asked);
    const move = last && {
      place: isDrawnRef.current ? getViewport() : last.place,
      window,
      before: last.layout,
      after: layout,
    };
    const place = move
      ? placeAfter(move, asked ?? firstInSight(picked, move))
      : firstView(layout, window);

    placesRef.current.set(key, { place, layout });
    void setViewport(place);

    if (asked && title && isOutOfSight(title, getViewport(), window)) {
      show(boxInFocus(layout, asked), key === MapKind.group ? moveIntoView : bringIntoView);
    }

    isDrawnRef.current = true;
    keptRef.current = undefined;
  }, [layout]);

  return keptRef;
}

/** Keeps a spot that is in sight there when the map gets smaller. */
export function useKeptInSight(layout: AnyLayout, spot: Spot | undefined, window: Size): void {
  const { getViewport } = useReactFlow();
  const show = useShowBox(layout);
  const windowRef = useRef(window);

  useLayoutEffect(() => {
    const box = spot && boxInFocus(layout, spot);

    if (box && !isOutOfSight(box, getViewport(), windowRef.current)) {
      show(box, moveIntoView);
    }

    windowRef.current = window;
  }, [window.width, window.height]);
}

export interface ShownFocus {
  onBlur: (event: FocusEvent) => void;
  /** Brings what has the focus into view, unless the reviewer only came back to it. */
  showFocused: (element: Element, box: Box | undefined) => void;
}

export function useShowFocused(
  { arrival }: Pick<MapState, 'arrival'>,
  layout?: GroupLayout,
): ShownFocus {
  const show = useShowBox(layout);
  const focusedWhenAwayRef = useRef<Element>(undefined);

  return {
    onBlur: ({ target }) => {
      focusedWhenAwayRef.current = target === document.activeElement ? target : undefined;
    },
    showFocused: (element, box) => {
      const isBack =
        element === focusedWhenAwayRef.current ||
        arrival === Arrival.comeBack ||
        arrival === Arrival.stay;

      if (!isBack && element.matches(':focus-visible')) {
        show(box);
      }
    },
  };
}

/** Always the same function, which does what the last `act` does. Call it before `useTarget`. */
export function useSameFunction<Given extends unknown[]>(
  act: (...given: Given) => void,
): (...given: Given) => void {
  const actRef = useRef(act);

  useLayoutEffect(() => {
    actRef.current = act;
  });

  return useCallback((...given) => {
    actRef.current(...given);
  }, []);
}

/** The card, or else its file or the title of its box: the first that is on the map. */
function focusOn(spot: Spot, options?: FocusOptions): void {
  spotsFrom(spot)
    .flatMap((each) => document.getElementById(elementIdOf(each)) ?? [])[0]
    ?.focus(options);
}

/** What opened or closed a box may still be drawn at its place from before, where the page would scroll to it. */
const isOpener = (inBoxes: MapTarget['inBoxes']): boolean =>
  inBoxes !== undefined && !('line' in inBoxes);

/** Goes to the spot the map still has to go to, once that is drawn. */
export function useTarget(
  layout: AnyLayout,
  { state: { target, arrival }, change }: Pick<PageMemory, 'state' | 'change'>,
  spotHere: (target: MapTarget) => Spot | undefined,
): void {
  const show = useShowBox(layout);

  useLayoutEffect(() => {
    if (target === undefined) {
      return;
    }

    const spot = spotHere(target);

    if (spot !== undefined) {
      if (arrival === Arrival.visit) {
        show(boxToShow(layout, spot));
      } else if (arrival !== Arrival.stay) {
        show(boxInFocus(layout, spot), moveIntoView);
      }

      if (arrival !== Arrival.follow) {
        focusOn(spot, { preventScroll: isOpener(target.inBoxes) });
      }
    }

    change(arrive);
  }, [target]);
}
