import type { JSX, RefObject } from 'react';
import { PanelButton } from '../code/panel-button.js';
import { Tool, Tools } from '../ui/tool.js';
import { FACT_WORDS } from '../text/words.js';
import { CARD_WORDS, CardMode } from './card-text.js';
import type { PageMemory } from '../app/page-memory.js';
import { FolderTools } from './folder-tools.js';
import {
  closeAll,
  MapKind,
  openAll,
  showCards,
  shownFacts,
  shownMap,
  toggleFact,
  toggleOthers,
} from './map-state.js';
import { MapStatus, type MapStatusProps } from './map-status.js';
import { useGoBackToFiles } from './use-go-back-to-files.js';

interface MapToolbarProps extends MapStatusProps {
  memory: PageMemory;
  isFocusDueRef: RefObject<boolean>;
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
      {others === 0 || shownMap(state) !== MapKind.story ? null : (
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

/** Above the older maps. */
export const MapToolbar = (props: MapToolbarProps): JSX.Element => {
  const { review, memory, isFocusDueRef } = props;
  const shown = shownMap(memory.state);
  const goBackToFiles = useGoBackToFiles(memory, isFocusDueRef);

  return (
    <>
      <div className="map-toolbar">
        <div className="map-tools">
          <Tool
            onPress={({ currentTarget }) => {
              if (currentTarget instanceof Element) {
                goBackToFiles(currentTarget);
              }
            }}
          >
            Back to Files
          </Tool>
          {shown === MapKind.folder ? <FolderTools review={review} memory={memory} /> : null}
          {shown === MapKind.story ? <StoryTools review={review} memory={memory} /> : null}
        </div>
        <div className="map-tools">
          <MoreTools review={review} memory={memory} />
          <PanelButton memory={memory} hasListButton={false} />
        </div>
      </div>
      <ShowOnly {...props} />
    </>
  );
};
