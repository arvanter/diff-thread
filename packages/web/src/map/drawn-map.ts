import { useMemo } from 'react';
import { storyWarnings } from '../model/facts.js';
import type { GroupSpot } from '../model/file-groups.js';
import type { FolderLevel } from '../model/folders.js';
import type { CodePath, Picked, PickedLine } from '../model/paths.js';
import type { Review } from '../model/review.js';
import type { MapNode } from '../model/story-tree.js';
import { isOpenBox, type GroupLayout } from './boxes/group-layout.js';
import type { OpenLayouts } from './boxes/open-layouts.js';
import { pickOnGroups, type PickOnGroups } from './boxes/pick-on-groups.js';
import { closedSize } from './box-text.js';
import { cardSize, cardText, type Size } from './card-text.js';
import { folderLayoutOf, type FolderLayout } from './folder-layout.js';
import { layoutOf, type Box, type MapLayout } from './layout.js';
import {
  MapKind,
  shownLevel,
  shownMap,
  type FileSpot,
  type MapKey,
  type MapSpot,
  type MapState,
  type Spot,
} from './map-state.js';
import { pathOnFolders, type PathOnFolders } from './path-on-folders.js';
import { pathOnMap, type PathOnMap } from './path-on-map.js';
import type { ShownPath } from './shown-path.js';

/** The paths are absent while nothing is followed. */
export interface MapByStory {
  kind: typeof MapKind.story;
  level?: never;
  layout: MapLayout;
  path: PathOnMap | undefined;
  pick?: never;
}

export interface MapByFolder {
  kind: typeof MapKind.folder;
  level: FolderLevel;
  layout: FolderLayout;
  path: PathOnFolders | undefined;
  pick?: never;
}

export interface MapByGroup {
  kind: typeof MapKind.group;
  level?: never;
  layout: GroupLayout;
  path?: never;
  /** Absent while nothing is picked that this map can show. */
  pick?: PickOnGroups;
}

/** Without boxes of files. */
export type OlderMap = MapByStory | MapByFolder;

export type ShownMap = OlderMap | MapByGroup;

export function keyOf(map: ShownMap): MapKey {
  return map.kind === MapKind.group ? map.kind : map.level;
}

/** Where open code is: at the title of its file while that is what is picked, else at its card. */
export function spotOfOpened(
  { pick }: MapByGroup,
  spot: GroupSpot | undefined,
): FileSpot | undefined {
  const picked = pick?.spot;
  const isFilePicked = picked?.file !== undefined && !('card' in picked);

  return isFilePicked && picked.file === spot?.file ? picked : spot;
}

/** Where a card of a story is on the map that is shown. */
export function spotOnMap(
  { groupedFiles }: Review,
  map: ShownMap,
  spot: MapSpot | undefined,
): Spot | undefined {
  switch (map.kind) {
    case MapKind.story:
      return spot;
    case MapKind.folder:
      return map.level.spotOf(spot?.card);
    case MapKind.group:
      return spotOfOpened(map, groupedFiles.spotOf(spot?.card));
  }
}

const rightOf = ({ x, width }: Box): number => x + width;

/** Of the two boxes at the ends of a line, the one that the code panel would cover first, or else the first. */
export function boxFurtherRight(
  map: ShownMap,
  line: PickedLine['line'] | undefined,
): Spot | undefined {
  if (map.kind !== MapKind.group || line === undefined) {
    return undefined;
  }

  const [first, second = first] = [line.first, line.second].flatMap((end) =>
    map.layout.groups.filter(
      ({ group }) => group === end || group.files.some((file) => file === end),
    ),
  );

  return first && second && { group: (rightOf(second) > rightOf(first) ? second : first).group };
}

/** The same of its two files, while their box is open. */
function fileFurtherRight(
  { layout }: MapByGroup,
  { first, second }: PickedLine['line'],
): Spot | undefined {
  const files = layout.groups
    .filter(isOpenBox)
    .flatMap(({ group, files: placed }) => placed.map((file) => ({ group, ...file })));
  const [one, other] = files.filter(({ file }) => file === first || file === second);
  const last = one && other && rightOf(other) > rightOf(one) ? other : one;

  return last && { group: last.group, file: last.file };
}

/** What the code panel would cover first of a line whose links are beside the map. */
export function endFurtherRight(
  map: ShownMap,
  line: PickedLine['line'] | undefined,
): Spot | undefined {
  return map.kind === MapKind.group && line !== undefined
    ? (fileFurtherRight(map, line) ?? boxFurtherRight(map, line))
    : undefined;
}

type Placed = Omit<MapByStory, 'path'> | Omit<MapByFolder, 'path'> | MapByGroup;

function placedOn(
  { facts, trees }: Review,
  state: Pick<MapState, 'shown' | 'openStories' | 'byFolder' | 'openGroups' | 'mode'>,
  groupLayoutOf: OpenLayouts,
): Placed {
  const { openStories, byFolder, mode } = state;

  if (shownMap(state) === MapKind.group) {
    return { kind: MapKind.group, layout: groupLayoutOf(mode, state.openGroups) };
  }

  const level = shownLevel(state);
  const ofCard = (node: MapNode): Size => cardSize(cardText(node, mode), mode);

  if (level !== undefined) {
    const isOpen = (folder: FolderLevel['folders'][number]): boolean =>
      byFolder?.open.has(folder) === true;

    return {
      kind: MapKind.folder,
      level,
      layout: folderLayoutOf(level.folders, { isOpen, ofCard }),
    };
  }

  return {
    kind: MapKind.story,
    layout: layoutOf(trees, {
      isOpen: (storyNumber) => openStories.has(storyNumber),
      ofCard,
      ofClosed: ({ story }) => closedSize(story, storyWarnings(story, facts).length),
    }),
  };
}

interface PickAndPath {
  picked: Picked | undefined;
  path: CodePath | undefined;
}

function withPick(review: Review, placed: Placed, { picked, path }: PickAndPath): ShownMap {
  switch (placed.kind) {
    case MapKind.story:
      return { ...placed, path: path && pathOnMap(placed.layout, path) };
    case MapKind.folder:
      return { ...placed, path: path && pathOnFolders(placed.layout, path) };

    case MapKind.group: {
      const pick = picked && pickOnGroups(review, placed.layout, picked);

      return { ...placed, ...(pick === undefined ? {} : { pick }) };
    }
  }
}

interface MapAndPath {
  map: ShownMap;
  shownPath: ShownPath | undefined;
}

/** Has the same layout for as long as no box and no card changes its place. */
export function useDrawnMap(
  review: Review,
  state: MapState,
  groupLayoutOf: OpenLayouts,
): MapAndPath {
  const { picked, shown, openStories, byFolder, openGroups, mode } = state;
  const { pathOf } = review;
  const placed = useMemo(
    () =>
      placedOn(
        review,
        {
          openStories,
          mode,
          ...(shown === undefined ? {} : { shown }),
          ...(byFolder === undefined ? {} : { byFolder }),
          ...(openGroups === undefined ? {} : { openGroups }),
        },
        groupLayoutOf,
      ),
    [review, shown, openStories, byFolder, openGroups, mode, groupLayoutOf],
  );
  const isByGroup = placed.kind === MapKind.group;
  const path = useMemo(
    () => (picked === undefined || isByGroup ? undefined : pathOf(picked)),
    [pathOf, picked, isByGroup],
  );

  return useMemo(() => {
    const map = withPick(review, placed, { picked, path });
    const shownPath =
      picked === undefined || path === undefined || map.path === undefined
        ? undefined
        : { picked, path, onMap: map.path };

    return { map, shownPath };
  }, [review, placed, path, picked]);
}
