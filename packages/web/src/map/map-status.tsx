import type { JSX } from 'react';
import { amount } from '../text/amounts.js';
import { TextWithNames } from '../text/code-text.js';
import { nameOrPath } from '../text/code-words.js';
import type { FolderLevel } from '../model/folders.js';
import type { MapFact } from '../model/map-facts.js';
import type { Review } from '../model/review.js';
import type { PageMemory } from '../app/page-memory.js';
import { Tool } from '../ui/tool.js';
import { useKeptHeight } from '../ui/use-kept-height.js';
import { cardsWith } from './box-text.js';
import { isOpenBox, linesOn, type GroupLayout } from './boxes/group-layout.js';
import type { ShownMap } from './drawn-map.js';
import {
  MAP_ID,
  MapKind,
  STATUS_ID,
  clearPicked,
  shownFacts,
  shownMap,
  type MapState,
} from './map-state.js';
import { COVERS_CHANGE } from './folder-text.js';
import { pathWords } from './path-words.js';
import type { PickText } from './pick/pick-text.js';
import type { ShownPath } from './shown-path.js';
import styles from './map-status.module.css';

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

/** Where there is little room only the names are cut off, and never the numbers. */
const PickStatus = ({ label, after }: PickText): JSX.Element => (
  <>
    <span className={styles.label}>
      {label.map((part, index) =>
        typeof part === 'string' ? (
          <span key={index} className={styles.words}>
            {part}
          </span>
        ) : (
          <span key={index} className={styles.name} title={nameOrPath(part)}>
            <TextWithNames words={[part]} />
          </span>
        ),
      )}
    </span>
    {after === undefined ? null : (
      <>
        <span className="visually-hidden">. </span>
        <span className={styles.after}>{after}</span>
      </>
    )}
  </>
);

const STORIES_HINT =
  'Pick a card, or “Path” in a story, to see what it leads to and what leads to it.';

const GROUPS_HINT =
  'Pick a box or a file to see what references it, and what it references. Pick a file to read its code.';

const OPEN_GROUPS_HINT =
  'Pick a box, a file or a card to see what references it, and what it references. Pick a file or a card to read its code.';

function foldersHint({ folders }: FolderLevel): string {
  const hasUses = folders.some(({ uses }) => uses.length > 0);
  const orLinks = hasUses ? ', or a line under a folder’s name to see those links' : '';

  return `Pick a card to see its path${orLinks}. ${COVERS_CHANGE}`;
}

function groupsHint(layout: GroupLayout): string {
  const hasOpenBox = layout.groups.some(isOpenBox);
  const hint = hasOpenBox ? OPEN_GROUPS_HINT : GROUPS_HINT;

  return linesOn(layout).length === 0
    ? hint
    : `${hint} A line shows which box ${hasOpenBox ? 'or file ' : ''}references which.`;
}

function hintFor(map: ShownMap): string {
  switch (map.kind) {
    case MapKind.folder:
      return foldersHint(map.level);
    case MapKind.story:
      return STORIES_HINT;
    case MapKind.group:
      return groupsHint(map.layout);
  }
}

function shownFactOf(review: Review, state: MapState): MapFact | undefined {
  return shownMap(state) === MapKind.group
    ? undefined
    : shownFacts(review, state).find(({ kind }) => kind === state.shownFact);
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
  map: ShownMap;
  shownPath: ShownPath | undefined;
}

/** What is lit on the map, and how to light all of it again. */
export const MapStatus = ({ review, memory, map, shownPath }: MapStatusProps): JSX.Element => {
  const { state, change } = memory;
  const { pick } = map;
  const keptRef = useKeptHeight<HTMLDivElement>(true);
  const shown = shownFactOf(review, state);
  const isPicked = shownPath !== undefined || pick !== undefined;

  return (
    <div ref={keptRef} className="map-status note" data-has-pick={pick !== undefined}>
      {shown === undefined && !isPicked ? <p>{hintFor(map)}</p> : null}
      <p id={STATUS_ID} role="status">
        {pick === undefined ? (
          <FactAndPath shown={shown} shownPath={shownPath} />
        ) : (
          <PickStatus {...pick} />
        )}
      </p>
      {isPicked ? (
        <Tool
          onPress={() => {
            change(clearPicked);
            document.getElementById(MAP_ID)?.focus({ preventScroll: true });
          }}
        >
          {pick === undefined ? 'Clear the path' : 'Clear'}
        </Tool>
      ) : null}
    </div>
  );
};
