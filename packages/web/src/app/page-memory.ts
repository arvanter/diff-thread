import { useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { CodePlace } from '../code/code-place.js';
import { FIRST_PANEL_STATE, type PanelState } from '../code/panel-state.js';
import { Columns } from '../code/table-rows.js';
import type { FolderLevel } from '../model/folders.js';
import type { Review } from '../model/review.js';
import { NOTHING_REVIEWED, type Reviewed } from '../model/reviewed.js';
import { firstMapState, type MapState } from '../map/map-state.js';
import type { AnyLayout } from '../map/both-maps.js';
import type { MapPlace } from '../map/view.js';

/** Where the map was moved to, and where everything on it was then. */
export interface KeptPlace {
  place: MapPlace;
  layout: AnyLayout;
}

/** What lasts while the page is open, also when the reviewer goes to another section. */
export interface PageMemory {
  state: MapState;
  change: Dispatch<SetStateAction<MapState>>;
  /** Of each level of folders, and of the map by story without one; empty until it is first drawn. */
  placesRef: RefObject<Map<FolderLevel | undefined, KeptPlace>>;
  /** What is open in the code panel beside the map. */
  panel: PanelState;
  changePanel: Dispatch<SetStateAction<PanelState>>;
  /** Of the code panel, in percent of the map and the panel together. */
  panelWidthRef: RefObject<number>;
  /** Where the reviewer is in the list of the panel; empty until it is first drawn. */
  orderPlaceRef: RefObject<CodePlace | undefined>;
  reviewed: Reviewed;
  changeReviewed: Dispatch<SetStateAction<Reviewed>>;
  /** Of code that opens in the lists of other sections. */
  listColumns: Columns;
  changeListColumns: Dispatch<SetStateAction<Columns>>;
}

const FIRST_PANEL_WIDTH = 40;

export function usePageMemory(review: Review): PageMemory {
  const [state, change] = useState(() => firstMapState(review));
  const placesRef = useRef<Map<FolderLevel | undefined, KeptPlace>>(new Map());
  const [panel, changePanel] = useState(FIRST_PANEL_STATE);
  const panelWidthRef = useRef(FIRST_PANEL_WIDTH);
  const orderPlaceRef = useRef<CodePlace>(undefined);
  const [reviewed, changeReviewed] = useState(NOTHING_REVIEWED);
  const [listColumns, changeListColumns] = useState<Columns>(Columns.one);

  return {
    state,
    change,
    placesRef,
    panel,
    changePanel,
    panelWidthRef,
    orderPlaceRef,
    reviewed,
    changeReviewed,
    listColumns,
    changeListColumns,
  };
}
