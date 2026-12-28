import type { JSX } from 'react';
import { PanelButton } from '../code/panel-button.js';
import { openStep } from '../code/panel-state.js';
import { useWantsLight } from './pick/reader-wishes.js';
import { RoomForTool, Tool, Tools } from '../ui/tool.js';
import { FACT_WORDS } from '../text/words.js';
import { CardMode } from './card-text.js';
import type { PageMemory } from '../app/page-memory.js';
import { LinesBehindButton, RoomForLinesBehind } from './boxes/lines-behind-button.js';
import type { LinesBehind } from './boxes/lines-behind.js';
import { FolderTools } from './folder-tools.js';
import {
  closeAll,
  MapKind,
  keepInSight,
  openAll,
  showCards,
  shownFacts,
  shownMap,
  toggleFact,
  toggleFolders,
  toggleGroups,
  toggleLight,
  toggleOthers,
  type MapState,
} from './map-state.js';
import { MapStatus, type MapStatusProps } from './map-status.js';

const CARD_WORDS: Readonly<Record<CardMode, string>> = {
  [CardMode.compact]: 'Compact',
  [CardMode.detailed]: 'Detailed',
};

const MOVING_LIGHT = 'Moving light';

interface MapToolbarProps extends MapStatusProps {
  memory: PageMemory;
  linesBehind: LinesBehind | undefined;
}

const ShowOnly = (props: MapToolbarProps): JSX.Element => {
  const { review, memory } = props;
  const mapFacts = shownFacts(review, memory.state);
  const notGiven = review.facts.filter(({ lostImports }) => lostImports !== undefined);
  const { shownFact } = memory.state;
  const isHidden = shownMap(memory.state) === MapKind.group;

  return (
    <div className="map-toolbar">
      {isHidden || mapFacts.length + notGiven.length === 0 ? null : (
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

const LightTool = ({ memory: { state, change } }: Pick<MapToolbarProps, 'memory'>): JSX.Element =>
  useWantsLight() ? (
    <Tool
      isOn={state.isLightOff === undefined}
      onPress={() => {
        change(toggleLight);
      }}
    >
      {MOVING_LIGHT}
    </Tool>
  ) : (
    <RoomForTool>{MOVING_LIGHT}</RoomForTool>
  );

export const MapToolbar = (props: MapToolbarProps): JSX.Element => {
  const { review, memory, linesBehind } = props;
  const { state, change, panel, placesRef } = memory;
  const shown = shownMap(state);

  const show = (next: (before: MapState) => MapState): void => {
    change((before) => keepInSight(next(before), openStep(panel)?.card));
  };

  return (
    <>
      <div className="map-toolbar">
        <div className="map-tools">
          <Tools title="Group">
            <Tool
              isOn={shown === MapKind.group}
              onPress={() => {
                if (placesRef.current.has(MapKind.group)) {
                  show(toggleGroups);
                } else {
                  change(toggleGroups);
                }
              }}
            >
              Boxes of files
            </Tool>
            <Tool
              isOn={shown === MapKind.folder}
              onPress={() => {
                show((before) => toggleFolders(before, review));
              }}
            >
              By folder
            </Tool>
          </Tools>
          {shown === MapKind.folder ? <FolderTools review={review} memory={memory} /> : null}
          {shown === MapKind.story ? <StoryTools review={review} memory={memory} /> : null}
          {linesBehind && (
            <LinesBehindButton memory={memory} count={linesBehind.count} isOnMap={false} />
          )}
          {shown === MapKind.group && linesBehind === undefined ? <RoomForLinesBehind /> : null}
        </div>
        <div className="map-tools">
          <MoreTools review={review} memory={memory} />
          <PanelButton memory={memory} hasListButton={linesBehind !== undefined} />
          {shown === MapKind.group ? <LightTool memory={memory} /> : null}
        </div>
      </div>
      <ShowOnly {...props} />
    </>
  );
};
