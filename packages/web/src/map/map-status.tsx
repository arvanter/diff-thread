import type { JSX } from 'react';
import { amount } from '../text/amounts.js';
import { TextWithNames } from '../text/code-text.js';
import type { FolderLevel } from '../model/folders.js';
import type { MapFact } from '../model/map-facts.js';
import type { Review } from '../model/review.js';
import type { PageMemory } from '../app/page-memory.js';
import { Tool } from '../ui/tool.js';
import { cardsWith } from './box-text.js';
import {
  MAP_ID,
  MapKind,
  STATUS_ID,
  clearPicked,
  shownFacts,
  shownLevel,
  shownMap,
  type MapState,
} from './map-state.js';
import { COVERS_CHANGE } from './folder-text.js';
import { pathWords } from './path-words.js';
import type { ShownPath } from './shown-path.js';

function wordsAbout({ kind, cards, notOnMap }: MapFact): string {
  const onMap = `${cardsWith(kind, cards.length)}.`;

  return notOnMap === 0
    ? onMap
    : `${onMap} ${amount(notOnMap, 'more is', 'more are')} in code that isn’t on the map. The overview has them all.`;
}

const PathStatus = ({ shownPath }: { shownPath: ShownPath }): JSX.Element => {
  const { title, about } = pathWords(shownPath);

  return (
    <>
      <b>
        <TextWithNames words={title} />
      </b>
      : {about}
    </>
  );
};

const STORIES_HINT =
  'Pick a card, or “Path” in a story, to see what it leads to and what leads to it.';

const GROUPS_HINT = 'Pick a file to read its code. A line shows which box uses which.';

function foldersHint({ folders }: FolderLevel): string {
  const hasUses = folders.some(({ uses }) => uses.length > 0);
  const orLinks = hasUses ? ', or a line under a folder’s name to see those links' : '';

  return `Pick a card to see its path${orLinks}. ${COVERS_CHANGE}`;
}

function hintFor(state: MapState): string {
  const level = shownLevel(state);

  if (level !== undefined) {
    return foldersHint(level);
  }

  return shownMap(state) === MapKind.group ? GROUPS_HINT : STORIES_HINT;
}

function shownFactOf(review: Review, state: MapState): MapFact | undefined {
  return shownMap(state) === MapKind.group
    ? undefined
    : shownFacts(review, state).find(({ kind }) => kind === state.shownFact);
}

export interface MapStatusProps {
  review: Review;
  memory: Pick<PageMemory, 'state' | 'change'>;
  shownPath: ShownPath | undefined;
}

/** What is lit on the map, and how to light all of it again. */
export const MapStatus = ({ review, memory, shownPath }: MapStatusProps): JSX.Element => {
  const { state, change } = memory;
  const shown = shownFactOf(review, state);

  return (
    <div className="map-status note">
      {shown === undefined && shownPath === undefined ? <p>{hintFor(state)}</p> : null}
      <p id={STATUS_ID} role="status">
        {shown === undefined ? null : wordsAbout(shown)}
        {shown === undefined || shownPath === undefined ? null : ' '}
        {shownPath === undefined ? null : <PathStatus shownPath={shownPath} />}
      </p>
      {shownPath === undefined ? null : (
        <Tool
          onPress={() => {
            change(clearPicked);
            document.getElementById(MAP_ID)?.focus({ preventScroll: true });
          }}
        >
          Clear the path
        </Tool>
      )}
    </div>
  );
};
