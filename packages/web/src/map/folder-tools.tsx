import { useId, type JSX } from 'react';
import { openStep } from '../code/panel-state.js';
import type { Review } from '../model/review.js';
import type { PageMemory } from '../app/page-memory.js';
import { Tool, Tools } from '../ui/tool.js';
import {
  LevelStep,
  closeFolders,
  keepInSight,
  levelNextTo,
  openFolders,
  showLevel,
  shownLevel,
} from './map-state.js';

interface LevelToolProps extends FolderToolsProps {
  step: LevelStep;
  /** The id of the text that says which level is on the map. */
  levelId: string;
}

const LEVEL_WORDS = {
  [LevelStep.up]: { name: 'Level up', whyOff: 'This is the highest level' },
  [LevelStep.down]: { name: 'Level down', whyOff: 'This is the deepest level' },
} as const;

const LevelTool = ({ review, memory, step, levelId }: LevelToolProps): JSX.Element => {
  const { state, change, panel } = memory;
  const { name, whyOff } = LEVEL_WORDS[step];
  const next = levelNextTo(review, state, step);
  const hasOneLevel = review.folderLevels.length === 1;

  return next === undefined ? (
    <Tool isOff title={hasOneLevel ? 'There is only one level' : whyOff}>
      {name}
    </Tool>
  ) : (
    <Tool
      describedBy={levelId}
      onPress={() => {
        change((before) => keepInSight(showLevel(before, next), openStep(panel)?.card));
      }}
    >
      {name}
    </Tool>
  );
};

interface FolderToolsProps {
  review: Review;
  memory: PageMemory;
}

/** For the map by folder: all boxes at once, and how deep the folders are that have one. */
export const FolderTools = ({ review, memory }: FolderToolsProps): JSX.Element => {
  const { state, change } = memory;
  const levelId = useId();
  const { folderLevels } = review;
  const level = shownLevel(state);
  const number = level === undefined ? 1 : folderLevels.indexOf(level) + 1;

  return (
    <Tools title="Folders">
      <Tool
        onPress={() => {
          change(openFolders);
        }}
      >
        Open all
      </Tool>
      <Tool
        onPress={() => {
          change(closeFolders);
        }}
      >
        Close all
      </Tool>
      <LevelTool review={review} memory={memory} step={LevelStep.up} levelId={levelId} />
      <LevelTool review={review} memory={memory} step={LevelStep.down} levelId={levelId} />
      <span id={levelId} className="note" aria-live="polite">
        {`Level ${String(number)} of ${String(folderLevels.length)}`}
      </span>
    </Tools>
  );
};
