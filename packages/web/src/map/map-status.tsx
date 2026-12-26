import type { JSX } from 'react';
import { amount } from '../text/amounts.js';
import { TextWithNames } from '../text/code-text.js';
import type { FolderLevel } from '../model/folders.js';
import type { MapFact } from '../model/map-facts.js';
import type { Review } from '../model/review.js';
import type { PageMemory } from '../app/page-memory.js';
import { Tool } from '../ui/tool.js';
import { cardsWith } from './box-text.js';
import { MAP_ID, STATUS_ID, clearPicked, shownFacts, shownLevel } from './map-state.js';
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

function foldersHint({ folders }: FolderLevel): string {
  const hasUses = folders.some(({ uses }) => uses.length > 0);
  const orLinks = hasUses ? ', or a line under a folder’s name to see those links' : '';

  return `Pick a card to see its path${orLinks}. ${COVERS_CHANGE}`;
}

export interface MapStatusProps {
  review: Review;
  memory: Pick<PageMemory, 'state' | 'change'>;
  shownPath: ShownPath | undefined;
}

/** What is lit on the map, and how to light all of it again. */
export const MapStatus = ({ review, memory, shownPath }: MapStatusProps): JSX.Element => {
  const { state, change } = memory;
  const level = shownLevel(state);
  const shown = shownFacts(review, state).find(({ kind }) => kind === state.shownFact);

  return (
    <div className="map-status note">
      {shown === undefined && shownPath === undefined ? (
        <p>{level === undefined ? STORIES_HINT : foldersHint(level)}</p>
      ) : null}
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
