import { useMemo } from 'react';
import type { FileGroup } from '../../model/file-groups.js';
import { useWantsLight } from './reader-wishes.js';
import type { MapState } from '../map-state.js';
import { useIsFlying } from '../movement/mover.js';
import { useRestingZoom } from '../use-map-moves.js';
import { lightOf, type Picked } from './light-times.js';
import type { MovingLight } from './moving-light.js';

/**
 * Undefined while there is no light, as during a zoom. It starts anew with every other `picked`, so
 * that has to be the same one for as long as neither the pick nor a place on the map changes. Call
 * it after the hooks that place the map, because the speed follows from the zoom.
 */
export function useLightOfPick(
  picked: Picked | undefined,
  { isLightOff }: Pick<MapState, 'isLightOff'>,
): MovingLight | undefined {
  const isFlying = useIsFlying();
  const isOn = useWantsLight() && isLightOff === undefined && !isFlying;
  const zoom = useRestingZoom(picked);

  return useMemo(
    () =>
      picked !== undefined && zoom !== undefined && isOn
        ? { light: lightOf(picked, zoom), start: Number(document.timeline.currentTime) }
        : undefined,
    [picked, zoom, isOn],
  );
}

/** The whole light, but of its lines only those between the boxes, or those in one. */
export function useLightOnLines(
  moving: MovingLight | undefined,
  box?: FileGroup,
): MovingLight | undefined {
  return useMemo(() => {
    const lines = moving?.light.lines.filter(({ line }) => line.inBox === box);

    return moving && lines && { ...moving, light: { ...moving.light, lines } };
  }, [moving, box]);
}
