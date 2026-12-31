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
import { useMover } from './movement/mover.js';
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
  followEdge,
  isOutOfSight,
  linesWithoutWay,
  moveIntoView,
  moveToMiddle,
  partInSight,
  placeToSee,
  placeAfter,
  type MapMove,
  type MapPlace,
  type RoomOnMap,
} from './view.js';

const STEP = 80;
const ZOOM_TOOLS_HEIGHT = PRESS.press + SPACE.inside;
/** So much of a map counts as in sight, however low the window is. */
const LEAST_IN_WINDOW = 200;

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
function useMeasure(): () => RoomOnMap {
  const { optionsStore, viewportStore } = useReactFlowStoreApi();

  return () => {
    const { domNode: map } = optionsStore.getState();
    const { clientWidth: width = 0, clientHeight: height = 0 } = map ?? {};

    if (!map || width === 0 || height === 0) {
      const { width: last, height: lastHeight } = viewportStore.getState();

      return { width: last, height: lastHeight };
    }

    const { bottom } = map.getBoundingClientRect();
    const below = Math.min(bottom - window.innerHeight, height - LEAST_IN_WINDOW);

    return { width, height, belowWindow: Math.max(0, below) };
  };
}

export function isPressedAlone({ ctrlKey, metaKey, altKey }: KeyboardEvent): boolean {
  return !ctrlKey && !metaKey && !altKey;
}

export function useMapKeys(): (event: KeyboardEvent) => void {
  const { getViewport, setViewport, zoomIn, zoomOut, zoomTo } = useReactFlow();
  const { endAll } = useMover();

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
      endAll();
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
  const { endAll } = useMover();
  const mapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const map = mapRef.current;
    let zoomAtStart = FULL_SIZE;

    const onStart = (event: Event): void => {
      event.preventDefault();
      endAll();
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

interface WayToShow {
  move?: typeof bringIntoView;
  /** At once, or seen sliding. */
  isSlide?: boolean;
}

/** Moves the map as little as it takes to see a box on it, above the buttons at its lower edge. */
export function useShowBox(
  layout: AnyLayout | undefined,
): (box: Box | undefined, way?: WayToShow) => void {
  const { goTo, slideTo, restingPlace } = useMover();
  const measure = useMeasure();
  const isPanelBelow = useIsPanelBelow();

  return (box, { move = bringIntoView, isSlide = false } = {}) => {
    if (box !== undefined) {
      const room = measure();

      const window = {
        ...room,
        height: room.height - ZOOM_TOOLS_HEIGHT,
        hasListButton: !isPanelBelow && linesWithoutWay(layout).length > 0,
      };

      const place = move(restingPlace(), box, window);

      if (isSlide) {
        slideTo(place);
      } else {
        goTo(place);
      }
    }
  };
}

/** Says whether any of a spot can be seen now, or of the title of a box of files any of its name. */
export function useIsInSight(layout: AnyLayout): (spot: Spot) => boolean {
  const { restingPlace } = useMover();
  const measure = useMeasure();

  return (spot) => {
    const box = placeToSee(layout, spot);

    return box !== undefined && !isOutOfSight(box, restingPlace(), measure());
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

const isWholePlace = (kept: Spot | MapPlace | undefined): kept is MapPlace =>
  kept !== undefined && 'zoom' in kept;

/**
 * Keeps the map steady on the screen when `layout` changes, as `placeAfter` says. The spot in the
 * ref it returns is kept once, and comes into view when it was out of sight, with boxes of files at
 * the zoom that the map has. A whole place of the map in the ref wins.
 */
export function useSteadyMap<Kept extends Spot>(
  layout: AnyLayout,
  placesRef: PageMemory['placesRef'],
  { key, picked = [] }: MapToKeep = {},
): RefObject<Kept | MapPlace | undefined> {
  const { restingPlace, goTo } = useMover();
  const show = useShowBox(layout);
  const measure = useMeasure();
  const isDrawnRef = useRef(false);
  const keptRef = useRef<Kept | MapPlace>(undefined);

  const placeWith = (asked: Spot | undefined, window: Size): MapPlace => {
    const last = placesRef.current.get(key);

    if (last === undefined) {
      return firstView(layout, window);
    }

    const place = isDrawnRef.current ? restingPlace() : last.place;
    const move = { place, window, before: last.layout, after: layout };

    return placeAfter(move, asked ?? firstInSight(picked, move));
  };

  useLayoutEffect(() => {
    const window = measure();
    const { current: kept } = keptRef;
    const asked = isWholePlace(kept) ? undefined : kept;
    const title = asked && boxOfSpot(layout, asked);
    const place = isWholePlace(kept) ? kept : placeWith(asked, window);

    placesRef.current.set(key, { place, layout });
    goTo(place);

    if (asked && title && isOutOfSight(title, place, window)) {
      show(boxInFocus(layout, asked), key === MapKind.group ? { move: moveIntoView } : {});
    }

    isDrawnRef.current = true;
    keptRef.current = undefined;
  }, [layout]);

  return keptRef;
}

interface KeptBeside {
  spot: Spot | undefined;
  window: Size;
  isPanelOpen: boolean;
}

/**
 * Keeps a spot that is in sight there when the map gets smaller: it slides when the code panel
 * opens, and goes along evenly with an edge that is dragged.
 */
export function useKeptInSight(layout: AnyLayout, { spot, window, isPanelOpen }: KeptBeside): void {
  const { goTo, restingPlace, endAll } = useMover();
  const show = useShowBox(layout);
  const windowRef = useRef(window);
  const wasPanelOpenRef = useRef(isPanelOpen);

  useLayoutEffect(() => {
    const isOpening = isPanelOpen && !wasPanelOpenRef.current;
    const box = spot && boxInFocus(layout, spot);
    const isNew =
      window.width !== windowRef.current.width || window.height !== windowRef.current.height;

    if (isNew && !isOpening) {
      goTo(restingPlace());
      endAll();
    }

    if (box && !isOutOfSight(box, restingPlace(), windowRef.current)) {
      show(box, isOpening ? { move: moveIntoView, isSlide: true } : { move: followEdge });
    }

    wasPanelOpenRef.current = isPanelOpen;
    windowRef.current = window;
  }, [window.width, window.height]);
}

export interface ShownFocus {
  onBlur: (event: FocusEvent) => void;
  /** Brings what has the focus into view, unless the reviewer pressed it or only came back to it. */
  showFocused: (element: Element, box: Box | undefined) => void;
}

export function useShowFocused(
  { arrival }: Pick<MapState, 'arrival'>,
  layout?: GroupLayout,
): ShownFocus {
  const show = useShowBox(layout);
  const mover = useMover();
  const focusedWhenAwayRef = useRef<Element>(undefined);

  return {
    onBlur: ({ target }) => {
      focusedWhenAwayRef.current = target === document.activeElement ? target : undefined;
    },
    showFocused: (element, box) => {
      const isSeenAlready =
        mover.pressedAt !== undefined ||
        element === focusedWhenAwayRef.current ||
        arrival === Arrival.comeBack ||
        arrival === Arrival.stay;

      if (!isSeenAlready && element.matches(':focus-visible')) {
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

const isLine = (inBoxes: MapTarget['inBoxes']): boolean =>
  inBoxes !== undefined && 'line' in inBoxes;

/** Goes to the spot the map still has to go to, once that is drawn. */
export function useTarget(
  layout: AnyLayout,
  { state: { target, arrival }, change }: Pick<PageMemory, 'state' | 'change'>,
  spotHere: (target: MapTarget) => Spot | undefined,
): void {
  const show = useShowBox(layout);
  const isPanelBelow = useIsPanelBelow();

  const goTo = (spot: Spot): void => {
    if (arrival === Arrival.visit) {
      show(boxToShow(layout, spot));
    } else if (arrival !== Arrival.stay) {
      const move = arrival === Arrival.goOn ? moveToMiddle : moveIntoView;

      show(boxInFocus(layout, spot), { move, isSlide: true });
    }
  };

  useLayoutEffect(() => {
    if (target === undefined) {
      return;
    }

    const spot = spotHere(target);

    if (spot !== undefined) {
      goTo(spot);

      if (arrival !== Arrival.follow && arrival !== Arrival.goOn) {
        const { inBoxes } = target;
        /** What opened or closed a box may still be drawn at its place from before. */
        const isStill = inBoxes !== undefined || (arrival === Arrival.stay && !isPanelBelow);

        focusOn(spot, { preventScroll: isStill && !isLine(inBoxes) });
      }
    }

    change(arrive);
  }, [target]);
}
