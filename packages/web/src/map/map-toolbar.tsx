import type { JSX } from 'react';
import type { MapFact } from '../model/map-facts.js';
import type { Review } from '../model/review.js';
import { FACT_WORDS } from '../words.js';
import { cardsWith } from './box-text.js';
import { CardMode } from './card-text.js';
import type { MapMemory } from './map-memory.js';
import { STATUS_ID, closeAll, openAll, showCards, toggleFact, toggleOthers } from './map-state.js';
import { Tool, Tools } from './tool.js';

const CARD_WORDS: Readonly<Record<CardMode, string>> = {
  [CardMode.compact]: 'Compact',
  [CardMode.detailed]: 'Detailed',
};

function wordsAbout({ kind, cards, notOnMap }: MapFact): string {
  const onMap = `${cardsWith(kind, cards.length)}.`;

  return notOnMap === 0
    ? onMap
    : `${onMap} ${String(notOnMap)} more ${notOnMap === 1 ? 'is' : 'are'} in code that isn’t on the map. The overview has them all.`;
}

interface MapToolbarProps {
  review: Review;
  map: MapMemory;
}

const ShowOnly = ({ review: { mapFacts }, map }: MapToolbarProps): JSX.Element => {
  const { shownFact } = map.state;
  const shown = mapFacts.find(({ kind }) => kind === shownFact);

  return (
    <div className="map-toolbar">
      {mapFacts.length === 0 ? null : (
        <Tools title="Show only">
          {mapFacts.map(({ kind, cards }) => (
            <Tool
              key={kind}
              isOn={kind === shownFact}
              onPress={() => {
                map.change((state) => toggleFact(state, kind));
              }}
            >{`${FACT_WORDS[kind].title} (${String(cards.length)})`}</Tool>
          ))}
        </Tools>
      )}
      <p id={STATUS_ID} role="status" className="note">
        {shown === undefined ? null : wordsAbout(shown)}
      </p>
    </div>
  );
};

export const MapToolbar = ({ review, map }: MapToolbarProps): JSX.Element => {
  const { state, change } = map;
  const others = review.trees.reduce((sum, tree) => sum + tree.others.length, 0);

  return (
    <>
      <div className="map-toolbar">
        <Tools title="Stories">
          <Tool
            onPress={() => {
              change((before) => openAll(before, review.stories));
            }}
          >
            Open all
          </Tool>
          <Tool
            onPress={() => {
              change(closeAll);
            }}
          >
            Close all
          </Tool>
        </Tools>
        <Tools title="Cards">
          {Object.values(CardMode).map((mode) => (
            <Tool
              key={mode}
              isOn={state.mode === mode}
              onPress={() => {
                change((before) => showCards(before, mode));
              }}
            >
              {CARD_WORDS[mode]}
            </Tool>
          ))}
        </Tools>
        {others === 0 ? null : (
          <Tools title="Links">
            <Tool
              isOn={state.areOthersShown}
              onPress={() => {
                change(toggleOthers);
              }}
            >{`Other links (${String(others)})`}</Tool>
          </Tools>
        )}
      </div>
      <ShowOnly review={review} map={map} />
    </>
  );
};
