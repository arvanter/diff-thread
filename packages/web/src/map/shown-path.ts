import { useMemo } from 'react';
import type { CodePath, Picked } from '../model/paths.js';
import type { Review } from '../model/review.js';
import type { MapLayout } from './layout.js';
import type { MapState } from './map-state.js';
import { pathOnMap, type PathOnMap } from './path-on-map.js';

/** What the reviewer follows, and where it is on the map. */
export interface ShownPath {
  picked: Picked;
  path: CodePath;
  onMap: PathOnMap;
}

export function useShownPath(
  { pathOf }: Review,
  { picked }: MapState,
  layout: MapLayout,
): ShownPath | undefined {
  const path = useMemo(() => (picked === undefined ? undefined : pathOf(picked)), [pathOf, picked]);

  return useMemo(
    () =>
      picked === undefined || path === undefined
        ? undefined
        : { picked, path, onMap: pathOnMap(layout, path) },
    [picked, path, layout],
  );
}
