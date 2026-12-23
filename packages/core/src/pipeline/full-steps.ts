import { StoryStepType, symbolIdToKey, type StoryStep } from '../types/index.js';

export function keysShownInFull(steps: readonly StoryStep[]): string[] {
  return steps.flatMap((step) =>
    step.type === StoryStepType.full ? [symbolIdToKey(step.step.symbolChange.symbol)] : [],
  );
}
