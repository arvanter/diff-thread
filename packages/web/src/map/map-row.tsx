import type { JSX, RefObject } from 'react';
import type { PageMemory } from '../app/page-memory.js';
import { NextTools } from '../code/next-tools.js';
import { PanelButton } from '../code/panel-button.js';
import type { Review } from '../model/review.js';
import { countInChange } from '../model/reviewed.js';
import { Progress } from '../ui/progress.js';
import { LinesBehindButton, RoomForLinesBehind } from './boxes/lines-behind-button.js';
import type { LinesBehind } from './boxes/lines-behind.js';
import type { MapByGroup } from './drawn-map.js';
import { PickChip } from './pick-chip.js';
import { ViewMenu } from './view-menu.js';
import styles from './map-row.module.css';

interface MapRowProps {
  review: Review;
  memory: PageMemory;
  map: MapByGroup;
  linesBehind: LinesBehind | undefined;
  isFocusDueRef: RefObject<boolean>;
}

/** Above the map with boxes of files. Only the pick has the room that is left, so nothing else moves. */
export const MapRow = ({
  review,
  memory,
  map,
  linesBehind,
  isFocusDueRef,
}: MapRowProps): JSX.Element => (
  <div className={styles.row} data-is-map-row>
    <NextTools review={review} picked={memory.state.picked} memory={memory} />
    <div className={styles.pick}>
      <PickChip pick={map.pick} change={memory.change} />
    </div>
    <div className={styles.view}>
      <Progress name="Reviewed" {...countInChange(review, memory.reviewed)} />
      <ViewMenu memory={memory} isFocusDueRef={isFocusDueRef} />
      <PanelButton memory={memory} hasListButton={linesBehind !== undefined} hasOnlyIcon />
    </div>
    <div className={styles.lines}>
      {linesBehind === undefined ? (
        <RoomForLinesBehind />
      ) : (
        <LinesBehindButton memory={memory} count={linesBehind.count} isOnMap={false} />
      )}
    </div>
  </div>
);
