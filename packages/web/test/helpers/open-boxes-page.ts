import { MapSection } from '../../src/map/map-section.js';
import { MapKind, elementIdOf } from '../../src/map/map-state.js';
import type { PlacedCode } from '../../src/model/placed-code.js';
import type { FileGroup } from '../../src/model/file-groups.js';
import type { Review } from '../../src/model/review.js';
import { found } from './found.js';
import { REVIEW, SOURCES, boxOf, fileOf, nameOf, type BoxName } from './opened-boxes.js';
import { SHARED_PARTS } from './parts.js';
import { standInForResizeObserver } from './resize-observer.js';
import { changeMap, showSection } from './section-page.js';

const { group } = SHARED_PARTS;

export const cardNamed = (name: string): PlacedCode =>
  found(REVIEW.cards.find((card) => nameOf(card) === name));
export const spotOfCard = (name: string): ReturnType<typeof SOURCES.groupedFiles.spotOf> =>
  SOURCES.groupedFiles.spotOf(cardNamed(name).node.id);

export const cardOnMap = (name: string): HTMLElement =>
  found(document.getElementById(elementIdOf(found(spotOfCard(name)))) ?? undefined);

const groupHolding = (name: string): FileGroup =>
  found(SOURCES.groupedFiles.groups.find(({ files }) => files.includes(fileOf(name))));

export const fileOnMap = (name: string): HTMLElement =>
  found(
    document.getElementById(elementIdOf({ group: groupHolding(name), file: fileOf(name) })) ??
      undefined,
  );
export const boxOnMap = (name: BoxName): HTMLElement =>
  found(
    document.getElementById(elementIdOf({ group: boxOf(name) }))?.closest<HTMLElement>(group) ??
      undefined,
  );

/** The round button of a box. */
export const buttonOf = (name: BoxName): HTMLElement =>
  found(document.getElementById(elementIdOf({ group: boxOf(name), isButton: true })) ?? undefined);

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
