import type { FocusEventHandler, JSX, KeyboardEventHandler, ReactNode } from 'react';
import type { LineOpener } from '../code/panel-actions.js';
import type { Picked } from '../model/paths.js';
import type { PageMemory } from '../app/page-memory.js';
import type { GroupLayout } from './boxes/group-layout.js';
import type { CardActions } from './card.js';
import type { FolderLayout } from './folder-layout.js';
import type { MapLayout } from './layout.js';
import { ON_PATH_ID, type MapSpot } from './map-state.js';

/** Of the map by story, of the one by folder, or of the one with boxes of files. */
export type AnyLayout = MapLayout | FolderLayout | GroupLayout;

/** What a map needs. */
export interface OnMapProps
  extends
    Pick<PageMemory, 'state' | 'change' | 'placesRef' | 'reviewed'>,
    Pick<CardActions, 'onOpen'> {
  /** The card whose code is open beside the map. */
  openedCard: MapSpot | undefined;
  onOpenLine: LineOpener;
}

interface BoxesOnMapProps {
  picked: Picked | undefined;
  onBlur: FocusEventHandler;
  onKeyDown?: KeyboardEventHandler;
  children: ReactNode;
}

/** Around everything that is drawn on the map. */
export const BoxesOnMap = ({
  picked,
  onBlur,
  onKeyDown,
  children,
}: BoxesOnMapProps): JSX.Element => (
  <div className="stories" data-picked={picked?.kind} onBlur={onBlur} onKeyDown={onKeyDown}>
    <span id={ON_PATH_ID} hidden>
      On the path
    </span>
    {children}
  </div>
);
