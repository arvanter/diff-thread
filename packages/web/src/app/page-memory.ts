import { useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { CodePlace } from '../code/code-place.js';
import { FIRST_PANEL_STATE, type PanelState } from '../code/panel-state.js';
import { Columns } from '../code/table-rows.js';
import type { Review } from '../model/review.js';
import { NOTHING_REVIEWED, type Reviewed } from '../model/reviewed.js';
import { firstMapState, type MapKey, type MapState } from '../map/map-state.js';
import type { AnyLayout } from '../map/both-maps.js';
import { openLayouts, type LayoutsOfChange } from '../map/boxes/open-layouts.js';
import type { MapPlace } from '../map/view.js';
import { Theme, useTheme } from './theme.js';

/** Where the map was moved to, and where everything on it was then. */
export interface KeptPlace {
  place: MapPlace;
  layout: AnyLayout;
}

/** What lasts while the page is open, also when the reviewer goes to another section. */
export interface PageMemory {
  state: MapState;
  change: Dispatch<SetStateAction<MapState>>;
  /** Of each map; empty until one is first drawn. */
  placesRef: RefObject<Map<MapKey, KeptPlace>>;
  /** The map with boxes of files, which takes long to work out. */
  groupLayoutOf: LayoutsOfChange;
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
  theme: Theme;
  changeTheme: Dispatch<SetStateAction<Theme>>;
}

const FIRST_PANEL_WIDTH = 40;

export function usePageMemory(review: Review): PageMemory {
  const [state, change] = useState(() => firstMapState(review));
  const placesRef = useRef<Map<MapKey, KeptPlace>>(new Map());
  const [groupLayoutOf] = useState(() => openLayouts(review.groupedFiles, review.linkedCards));
  const [panel, changePanel] = useState(FIRST_PANEL_STATE);
  const panelWidthRef = useRef(FIRST_PANEL_WIDTH);
  const orderPlaceRef = useRef<CodePlace>(undefined);
  const [reviewed, changeReviewed] = useState(NOTHING_REVIEWED);
  const [listColumns, changeListColumns] = useState<Columns>(Columns.one);
  const [theme, changeTheme] = useState<Theme>(Theme.system);

  useTheme(theme);

  return {
    state,
    change,
    placesRef,
    groupLayoutOf,
    panel,
    changePanel,
    panelWidthRef,
    orderPlaceRef,
    reviewed,
    changeReviewed,
    listColumns,
    changeListColumns,
    theme,
    changeTheme,
  };
}
