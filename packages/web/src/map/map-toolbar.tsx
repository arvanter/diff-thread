import type { JSX } from 'react';
import { PanelButton } from '../code/panel-button.js';
import { Tool, Tools } from '../tool.js';
import { FACT_WORDS } from '../words.js';
import { CardMode } from './card-text.js';
import type { PageMemory } from '../page-memory.js';
import { closeAll, openAll, showCards, toggleFact, toggleOthers } from './map-state.js';
import { MapStatus, type MapStatusProps } from './map-status.js';

const CARD_WORDS: Readonly<Record<CardMode, string>> = {
  [CardMode.compact]: 'Compact',
  [CardMode.detailed]: 'Detailed',
};

interface MapToolbarProps extends MapStatusProps {
  memory: PageMemory;
}

const ShowOnly = (props: MapToolbarProps): JSX.Element => {
  const { review, memory } = props;
  const { facts, mapFacts } = review;
  const notGiven = facts.filter(({ lostImports }) => lostImports !== undefined);
  const { shownFact } = memory.state;

  return (
    <div className="map-toolbar">
      {mapFacts.length + notGiven.length === 0 ? null : (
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
          {notGiven.map(({ kind }) => (
            <Tool key={kind} isOff title="The overview says why">
              {`${FACT_WORDS[kind].title} (not given)`}
            </Tool>
          ))}
        </Tools>
      )}
      <MapStatus {...props} />
    </div>
  );
};

export const MapToolbar = (props: MapToolbarProps): JSX.Element => {
  const { review, memory } = props;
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
      <ShowOnly {...props} />
    </>
  );
};
