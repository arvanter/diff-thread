import { useRef, type MouseEvent } from 'react';
import { isSecondPress } from '../../ui/second-press.js';
import type { Point } from '../boxes/lane-grid.js';
import { elementIdOf, type Spot } from '../map-state.js';
import { useMover } from './mover.js';

/** So far apart two presses are still on the same spot. */
const SAME_SPOT = 14;

interface PressOnTheWay {
  at: Point;
  /** When the button went down. */
  seen: Spot | undefined;
  isForLine: boolean;
  isTurn: boolean;
}

export interface PressHandlers {
  onMouseDownCapture: (event: MouseEvent) => void;
  onClickCapture: (event: MouseEvent) => void;
}

function pointOf({ clientX, clientY, currentTarget }: MouseEvent): Point {
  const { left, top } = currentTarget.getBoundingClientRect();

  return {
    x: clientX - left - currentTarget.clientLeft,
    y: clientY - top - currentTarget.clientTop,
  };
}

function isSameSpot(one: Point | undefined, other: Point): boolean {
  const [x, y] = [(one?.x ?? Infinity) - other.x, (one?.y ?? Infinity) - other.y];

  return x * x + y * y < SAME_SPOT * SAME_SPOT;
}

export function press(spot: Spot): void {
  const element = document.getElementById(elementIdOf(spot));

  element?.focus({ preventScroll: true });
  element?.click();
}

/**
 * While things are seen moving, the map below is at its new places already. So a press goes to what
 * is seen under the pointer, and a second one on the spot of the press that began it turns it around.
 * A key, and a press that was handed on, have no place and go where they were meant to.
 */
export function usePressesOnTheWay(onPress: (seen: Spot | undefined) => void): PressHandlers {
  const mover = useMover();
  const pressRef = useRef<PressOnTheWay>(undefined);

  const answer = (at: Point, act: () => void): void => {
    mover.pressedAt = at;
    act();
    setTimeout(() => {
      mover.pressedAt = undefined;
    });
  };

  return {
    onMouseDownCapture: (event) => {
      const flight = mover.flight();
      const at = pointOf(event);
      const target = event.target as Element;

      if (!isSecondPress(event)) {
        mover.stopSlide();
      }

      pressRef.current = flight && {
        at,
        seen: flight.seenAt(at),
        isForLine: flight.areLinesSeen() && target.closest('.lines-to-press') !== null,
        isTurn: isSameSpot(flight.startedAt, at),
      };

      if (flight !== undefined) {
        event.preventDefault();
      }
    },
    onClickCapture: (event) => {
      const { current: begun } = pressRef;

      pressRef.current = undefined;

      if (event.detail === 0) {
        return;
      }

      if (begun === undefined) {
        answer(pointOf(event), () => undefined);

        return;
      }

      const { at, seen, isForLine, isTurn } = begun;

      if (!isTurn && seen === undefined && isForLine) {
        return;
      }

      event.stopPropagation();
      event.preventDefault();

      if (isTurn) {
        answer(at, () => mover.turnBack?.());
      } else if (!isSecondPress(event)) {
        answer(at, () => {
          onPress(seen);
        });
      }
    },
  };
}
