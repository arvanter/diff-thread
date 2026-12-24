import type { JSX } from 'react';
import { amount } from '../amounts.js';
import { PanelButton } from '../code/panel-button.js';
import type { MapFact } from '../model/map-facts.js';
import type { Review } from '../model/review.js';
import { Tool, Tools } from '../tool.js';
import { FACT_WORDS } from '../words.js';
import { cardsWith } from './box-text.js';
import { CardMode } from './card-text.js';
import type { PageMemory } from '../page-memory.js';
import { STATUS_ID, closeAll, openAll, showCards, toggleFact, toggleOthers } from './map-state.js';

const CARD_WORDS: Readonly<Record<CardMode, string>> = {
  [CardMode.compact]: 'Compact',
  [CardMode.detailed]: 'Detailed',
};

function wordsAbout({ kind, cards, notOnMap }: MapFact): string {
  const onMap = `${cardsWith(kind, cards.length)}.`;

  return notOnMap === 0
    ? onMap
    : `${onMap} ${amount(notOnMap, 'more is', 'more are')} in code that isn’t on the map. The overview has them all.`;
}

interface MapToolbarProps {
  review: Review;
  memory: PageMemory;
}

const ShowOnly = ({ review: { mapFacts }, memory }: MapToolbarProps): JSX.Element => {
  const { shownFact } = memory.state;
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
                memory.change((state) => toggleFact(state, kind));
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

export const MapToolbar = ({ review, memory }: MapToolbarProps): JSX.Element => {
  const { state, change } = memory;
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
        <PanelButton memory={memory} />
      </div>
      <ShowOnly review={review} memory={memory} />
    </>
  );
};
