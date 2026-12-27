import { useMemo } from 'react';
import { storyWarnings } from '../model/facts.js';
import type { FolderLevel } from '../model/folders.js';
import type { Review } from '../model/review.js';
import type { MapNode } from '../model/story-tree.js';
import { closedSize } from './box-text.js';
import { cardSize, cardText, type Size } from './card-text.js';
import { folderLayoutOf, type FolderLayout } from './folder-layout.js';
import { layoutOf, type MapLayout } from './layout.js';
import { shownLevel, type MapState } from './map-state.js';
import { pathOnFolders, type PathOnFolders } from './path-on-folders.js';
import { pathOnMap, type PathOnMap } from './path-on-map.js';
import type { ShownPath } from './shown-path.js';

/** The paths are absent while nothing is followed. */
export interface MapByStory {
  level?: never;
  layout: MapLayout;
  path: PathOnMap | undefined;
}

export interface MapByFolder {
  level: FolderLevel;
  layout: FolderLayout;
  path: PathOnFolders | undefined;
}

type Placed = Omit<MapByStory, 'path'> | Omit<MapByFolder, 'path'>;

function placedOn(
  { facts, trees }: Review,
  state: Pick<MapState, 'shown' | 'openStories' | 'byFolder' | 'mode'>,
): Placed {
  const { openStories, byFolder, mode } = state;
  const level = shownLevel(state);
  const ofCard = (node: MapNode): Size => cardSize(cardText(node, mode), mode);

  if (level !== undefined) {
    const isOpen = (folder: FolderLevel['folders'][number]): boolean =>
      byFolder?.open.has(folder) === true;

    return { level, layout: folderLayoutOf(level.folders, { isOpen, ofCard }) };
  }

  return {
    layout: layoutOf(trees, {
      isOpen: (storyNumber) => openStories.has(storyNumber),
      ofCard,
      ofClosed: ({ story }) => closedSize(story, storyWarnings(story, facts).length),
    }),
  };
}

interface MapAndPath {
  map: MapByStory | MapByFolder;
  shownPath: ShownPath | undefined;
}

/** Has the same layout for as long as no box and no card changes its place. */
export function useDrawnMap(review: Review, state: MapState): MapAndPath {
  const { picked, shown, openStories, byFolder, mode } = state;
  const { pathOf } = review;
  const placed = useMemo(
    () =>
      placedOn(review, {
        openStories,
        mode,
        ...(shown === undefined ? {} : { shown }),
        ...(byFolder === undefined ? {} : { byFolder }),
      }),
    [review, shown, openStories, byFolder, mode],
  );
  const path = useMemo(() => (picked === undefined ? undefined : pathOf(picked)), [pathOf, picked]);

  return useMemo(() => {
    const map =
      placed.level === undefined
        ? { ...placed, path: path && pathOnMap(placed.layout, path) }
        : { ...placed, path: path && pathOnFolders(placed.layout, path) };
    const shownPath =
      picked === undefined || path === undefined || map.path === undefined
        ? undefined
        : { picked, path, onMap: map.path };

    return { map, shownPath };
  }, [placed, path, picked]);
}
