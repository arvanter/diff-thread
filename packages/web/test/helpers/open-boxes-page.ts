import { MapSection } from '../../src/map/map-section.js';
import { MapKind } from '../../src/map/map-state.js';
import type { FileGroup } from '../../src/model/file-groups.js';
import type { Review } from '../../src/model/review.js';
import { REVIEW, SOURCES } from './opened-boxes.js';
import { standInForResizeObserver } from './resize-observer.js';
import { changeMap, showSection } from './section-page.js';

/** On the map with boxes of files, in place of those that were open. */
export function openOnly(...open: readonly FileGroup[]): void {
  changeMap((state) => ({ ...state, shown: MapKind.group, openGroups: new Set(open) }));
}

/** The page whose memory holds these open boxes, of the made-up change unless another is given. */
export function showOpenBoxes(
  open: readonly FileGroup[],
  review: Review = { ...REVIEW, groupedFiles: SOURCES.groupedFiles },
): void {
  standInForResizeObserver();
  showSection(MapSection, review);
  openOnly(...open);
}
