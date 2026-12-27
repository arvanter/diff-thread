import type { ReviewPackage } from '@diffthread/core/types';
import { everyKind } from './every-kind.js';
import { modified, story, symbolAt } from './review-package.js';

/** Has a removed file, an unchanged one, and one without a link. */
export function everyFile(): ReviewPackage {
  const { walkthrough, ...rest } = everyKind();
  const alone = symbolAt('src/alone.ts', 'alone');

  return {
    ...rest,
    walkthrough: { ...walkthrough, stories: [...walkthrough.stories, story(modified(alone))] },
  };
}
