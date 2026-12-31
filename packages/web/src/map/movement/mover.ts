import { useReactFlow, useReactFlowStoreApi } from '@xyflow/react';
import { createContext, useContext, useState, useSyncExternalStore } from 'react';
import { wantsLessMotion } from '../pick/reader-wishes.js';
import type { Point } from '../boxes/lane-grid.js';
import type { Spot } from '../map-state.js';
import type { MapPlace } from '../view.js';
import { TIMES, wayAfter } from './curve.js';

const LONGEST_STEP = 20;

/** What moves above the map while that is unseen at its new places already. */
export interface Flight {
  show: (way: number) => void;
  onEnd: () => void;
  seenAt: (point: Point) => Spot | undefined;
  areLinesSeen: () => boolean;
  /** Where the press was that began it. */
  startedAt: Point | undefined;
}

export interface Mover {
  /** Where the map is seen now, also in the middle of a slide. */
  place: () => MapPlace;
  /** Whether anything may be seen moving. */
  canMove: () => boolean;
  fly: (flight: Flight) => void;
  flight: () => Flight | undefined;
  hearOfFlights: (listener: () => void) => () => void;
  goTo: (place: MapPlace) => void;
  /** At once where nothing may move, and below a flight. */
  slideTo: (place: MapPlace) => void;
  /** Where the map is once a slide has ended. */
  restingPlace: () => MapPlace;
  stopSlide: () => void;
  /** Ends all at once: the reviewer moves the map. */
  endAll: () => void;
  /** Where the press was that is being answered now. */
  pressedAt: Point | undefined;
  /** Gives back what was before the last change of the map. */
  turnBack: (() => void) | undefined;
}

interface MapToMove {
  place: () => MapPlace;
  setPlace: (place: MapPlace) => void;
  hasSize: () => boolean;
}

/** Calls `show` for each picture. Returns what stops it. */
function run(time: number, show: (way: number) => void, onEnd: () => void): () => void {
  let [gone, last] = [0, performance.now()];

  const next = (): void => {
    const now = performance.now();

    gone += Math.min(LONGEST_STEP, now - last);
    last = now;

    if (gone >= time) {
      onEnd();
    } else {
      frame = requestAnimationFrame(next);
      show(wayAfter(gone / time));
    }
  };

  let frame = requestAnimationFrame(next);

  return () => {
    cancelAnimationFrame(frame);
  };
}

function placeBetween(from: MapPlace, to: MapPlace, way: number): MapPlace {
  const between = (start: number, end: number): number => start + (end - start) * way;

  return {
    x: between(from.x, to.x),
    y: between(from.y, to.y),
    zoom: between(from.zoom, to.zoom),
  };
}

export const isSamePlace = (one: MapPlace, other: MapPlace): boolean =>
  one.x === other.x && one.y === other.y && one.zoom === other.zoom;

type Flights = Pick<Mover, 'fly' | 'flight' | 'hearOfFlights'> & { endFlight: () => void };

function createFlights(): Flights {
  const listeners = new Set<() => void>();
  let flying: { flight: Flight; stop: () => void } | undefined;

  const tellListeners = (): void => {
    listeners.forEach((listener) => {
      listener();
    });
  };

  const endFlight = (): void => {
    const ended = flying;

    if (ended !== undefined) {
      ended.stop();
      flying = undefined;
      ended.flight.onEnd();
      tellListeners();
    }
  };

  return {
    fly: (flight) => {
      flying?.stop();
      flying = { flight, stop: run(TIMES.open, flight.show, endFlight) };
      flight.show(0);
      tellListeners();
    },
    flight: () => flying?.flight,
    hearOfFlights: (listener) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
    endFlight,
  };
}

function createMover({ place, setPlace, hasSize }: MapToMove): Mover {
  const { endFlight, ...flights } = createFlights();
  let sliding: { to: MapPlace; stop: () => void } | undefined;

  const stopSlide = (): void => {
    sliding?.stop();
    sliding = undefined;
  };

  const goTo = (to: MapPlace): void => {
    stopSlide();
    setPlace(to);
  };

  const canMove = (): boolean =>
    hasSize() && document.visibilityState === 'visible' && !wantsLessMotion();

  const slide = (from: MapPlace, to: MapPlace): void => {
    const show = (way: number): void => {
      setPlace(placeBetween(from, to, way));
    };

    const stop = run(TIMES.move, show, () => {
      goTo(to);
    });

    sliding = { to, stop };
  };

  return {
    ...flights,
    place,
    canMove,
    goTo,
    slideTo: (to) => {
      const from = place();

      if (flights.flight() !== undefined || !canMove() || isSamePlace(from, to)) {
        goTo(to);
      } else {
        stopSlide();
        slide(from, to);
      }
    },
    restingPlace: () => sliding?.to ?? place(),
    stopSlide,
    endAll: () => {
      stopSlide();
      endFlight();
    },
    pressedAt: undefined,
    turnBack: undefined,
  };
}

export const MoverContext = createContext<Mover | undefined>(undefined);

export function useNewMover(): Mover {
  const { getViewport, setViewport } = useReactFlow();
  const { optionsStore } = useReactFlowStoreApi();

  return useState(() =>
    createMover({
      place: getViewport,
      setPlace: (place) => void setViewport(place),
      hasSize: () => {
        const { clientWidth = 0, clientHeight = 0 } = optionsStore.getState().domNode ?? {};

        return clientWidth > 0 && clientHeight > 0;
      },
    }),
  )[0];
}

/** Of the map that it is called in. */
export function useMover(): Mover {
  const mover = useContext(MoverContext);

  if (mover === undefined) {
    throw new Error('Only a map can be moved');
  }

  return mover;
}

/** Whether boxes, files or cards are seen moving. */
export function useIsFlying(): boolean {
  const { hearOfFlights, flight } = useMover();

  return useSyncExternalStore(hearOfFlights, () => flight() !== undefined);
}
