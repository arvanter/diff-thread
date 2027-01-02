import type { JSX } from 'react';
import { amount } from '../text/amounts.js';
import { TextWithNames } from '../text/code-text.js';
import type { FolderLevel } from '../model/folders.js';
import type { MapFact } from '../model/map-facts.js';
import type { Review } from '../model/review.js';
import type { PageMemory } from '../app/page-memory.js';
import { Tool } from '../ui/tool.js';
import { useKeptHeight } from '../ui/use-kept-height.js';
import { cardsWith } from './box-text.js';
import type { OlderMap } from './drawn-map.js';
import { MAP_ID, STATUS_ID, clearPicked, shownFacts, type MapState } from './map-state.js';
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

function hintFor({ level }: OlderMap): string {
  return level === undefined ? STORIES_HINT : foldersHint(level);
}

function shownFactOf(review: Review, state: MapState): MapFact | undefined {
  return shownFacts(review, state).find(({ kind }) => kind === state.shownFact);
}

interface FactAndPathProps {
  shown: MapFact | undefined;
  shownPath: ShownPath | undefined;
}

const FactAndPath = ({ shown, shownPath }: FactAndPathProps): JSX.Element => (
  <>
    {shown === undefined ? null : wordsAbout(shown)}
    {shown === undefined || shownPath === undefined ? null : ' '}
    {shownPath === undefined ? null : <PathStatus shownPath={shownPath} />}
  </>
);

export interface MapStatusProps {
  review: Review;
  memory: Pick<PageMemory, 'state' | 'change'>;
  map: OlderMap;
  shownPath: ShownPath | undefined;
}

/** What is lit on the map, and how to light all of it again. */
export const MapStatus = ({ review, memory, map, shownPath }: MapStatusProps): JSX.Element => {
  const { state, change } = memory;
  const keptRef = useKeptHeight<HTMLDivElement>(true);
  const shown = shownFactOf(review, state);
  const isPicked = shownPath !== undefined;

  return (
    <div ref={keptRef} className="map-status note">
      {shown === undefined && !isPicked ? <p>{hintFor(map)}</p> : null}
      <p id={STATUS_ID} role="status">
        <FactAndPath shown={shown} shownPath={shownPath} />
      </p>
      {isPicked ? (
        <Tool
          onPress={() => {
            change(clearPicked);
            document.getElementById(MAP_ID)?.focus({ preventScroll: true });
          }}
        >
          Clear the path
        </Tool>
      ) : null}
    </div>
  );
};
