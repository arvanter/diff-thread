import { useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { Review } from '../model/review.js';
import { firstMapState, type MapState } from './map-state.js';
import type { MapPlace } from './view.js';

/** What lasts while the page is open, also when the reviewer goes to another section. */
export interface MapMemory {
  state: MapState;
  change: Dispatch<SetStateAction<MapState>>;
  /** Where the map was moved to; empty until it is first drawn. */
  placeRef: RefObject<MapPlace | undefined>;
}

export function useMapMemory(review: Review): MapMemory {
  const [state, change] = useState(() => firstMapState(review));
  const placeRef = useRef<MapPlace>(undefined);

  return { state, change, placeRef };
}
