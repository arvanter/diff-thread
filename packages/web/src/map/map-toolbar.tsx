import type { JSX } from 'react';
import { PanelButton } from '../code/panel-button.js';
import { openStep } from '../code/panel-state.js';
import { Tool, Tools } from '../ui/tool.js';
import { FACT_WORDS } from '../text/words.js';
import { CardMode } from './card-text.js';
import type { PageMemory } from '../app/page-memory.js';
import { FolderTools } from './folder-tools.js';
import {
  closeAll,
  keepInSight,
  openAll,
  showCards,
  shownFacts,
  shownLevel,
  toggleFact,
  toggleFolders,
  toggleOthers,
} from './map-state.js';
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
  const mapFacts = shownFacts(review, memory.state);
  const notGiven = review.facts.filter(({ lostImports }) => lostImports !== undefined);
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

type BoxToolsProps = Pick<MapToolbarProps, 'review' | 'memory'>;

const StoryTools = ({ review, memory: { change } }: BoxToolsProps): JSX.Element => (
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
);

const MoreTools = ({ review, memory }: BoxToolsProps): JSX.Element => {
  const { state, change } = memory;
  const others = review.trees.reduce((sum, tree) => sum + tree.others.length, 0);

  return (
    <>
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
      {others === 0 || shownLevel(state) !== undefined ? null : (
        <Tools title="Links">
          <Tool
            isOn={state.areOthersShown}
            onPress={() => {
              change(toggleOthers);
            }}
          >{`Other links (${String(others)})`}</Tool>
        </Tools>
      )}
    </>
  );
};

export const MapToolbar = (props: MapToolbarProps): JSX.Element => {
  const { review, memory } = props;
  const { state, change, panel } = memory;
  const isByFolder = shownLevel(state) !== undefined;

  return (
    <>
      <div className="map-toolbar">
        <Tools title="Group">
          <Tool
            isOn={isByFolder}
            onPress={() => {
              change((before) => keepInSight(toggleFolders(before, review), openStep(panel)?.card));
            }}
          >
            By folder
          </Tool>
        </Tools>
        {isByFolder ? (
          <FolderTools review={review} memory={memory} />
        ) : (
          <StoryTools review={review} memory={memory} />
        )}
        <MoreTools review={review} memory={memory} />
        <PanelButton memory={memory} />
      </div>
      <ShowOnly {...props} />
    </>
  );
};
