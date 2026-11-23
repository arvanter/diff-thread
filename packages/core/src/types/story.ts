import type { SymbolId } from './symbol.js';
import type { Step } from './step.js';

/**
 * An entry point and the steps reachable from it, in reading order. A
 * symbol reached by several stories is a full step in one of them and a
 * `shared-ref` in the others.
 */
export interface Story {
  entryPoint: SymbolId;
  steps: StoryStep[];
}

export type StoryStep =
  | { type: 'full'; step: Step }
  | {
      type: 'shared-ref';
      symbol: SymbolId;
      /** Index into `Walkthrough.stories` of the story that shows this step in full. */
      renderedInStoryIndex: number;
    };
