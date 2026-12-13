import type { SymbolId } from './symbol.js';
import type { Step } from './step.js';

/**
 * The steps reachable from one starting symbol, in reading order. A story
 * starts at an entry point (a changed symbol no other changed symbol
 * reaches) or at a changed symbol shared by three or more stories, which
 * gets a story of its own. A symbol reached by several stories is a full
 * step in one of them and a `shared-ref` in the others.
 */
export interface Story {
  entryPoint: SymbolId;
  steps: StoryStep[];
}

export const StoryStepType = {
  full: 'full',
  sharedRef: 'shared-ref',
} as const;

export type StoryStepType = (typeof StoryStepType)[keyof typeof StoryStepType];

interface StoryStepPlace {
  /**
   * 0 for the story's first step, one more per level below it. The steps
   * are in depth-first order, so the list and the depths give the tree.
   */
  depth: number;
  /**
   * The unchanged symbols between the parent step and this one, in order
   * from the parent; each is listed in `Walkthrough.context.symbols`.
   * Absent when the parent reaches this symbol directly.
   */
  via?: SymbolId[];
}

export type StoryStep = StoryStepPlace &
  (
    | { type: typeof StoryStepType.full; step: Step }
    | {
        type: typeof StoryStepType.sharedRef;
        symbol: SymbolId;
        /** Index into `Walkthrough.stories` of the story that shows this step in full. */
        renderedInStoryIndex: number;
      }
  );
