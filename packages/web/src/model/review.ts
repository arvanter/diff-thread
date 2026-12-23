import type { ReviewPackage, SymbolChange } from '@diffthread/core/types';
import { cardNotes } from './card-notes.js';
import { countChangedLines, sumLines, type ChangedLines } from './changed-lines.js';
import { factGroups, type FactGroup } from './facts.js';
import { gapGroups, type GapGroup } from './gaps.js';
import { mapFacts, type MapFact } from './map-facts.js';
import { placeOf, type Place } from './places.js';
import { setAsideGroups, type SetAsideGroup } from './set-aside.js';
import { storiesOf, type ReviewStory } from './stories.js';
import { storyTrees, type StoryTree } from './story-tree.js';

export interface Revision {
  /** As it was given to the command. */
  ref: string;
  commit: string;
}

export interface UnplacedChange {
  change: SymbolChange;
  place: Place;
  lines: ChangedLines;
}

export interface Review {
  base: Revision;
  head: Revision;
  repo: string;
  /** The path of the tsconfig the analysis used. */
  project: string;
  stories: ReviewStory[];
  pieceCount: number;
  /** Of the stories' pieces; the lines set aside are not in it. */
  lines: ChangedLines;
  facts: FactGroup[];
  gaps: GapGroup[];
  /** What the map shows of each story, in the order of `stories`. */
  trees: StoryTree[];
  mapFacts: MapFact[];
  runWarnings: string[];
  /** Changes that are in no story and in no set-aside group. */
  unplaced: UnplacedChange[];
  setAside: SetAsideGroup[];
}

export function reviewOf(reviewPackage: ReviewPackage): Review {
  const { walkthrough } = reviewPackage;
  const { metadata } = walkthrough;
  const stories = storiesOf(walkthrough.stories);
  const facts = factGroups(walkthrough, stories);
  const gaps = gapGroups(walkthrough, stories);
  const { frontier } = walkthrough.context;
  const trees = storyTrees(walkthrough, stories, cardNotes({ facts, gaps, frontier }));

  return {
    base: { ref: metadata.baseRef, commit: metadata.baseCommit },
    head: { ref: metadata.headRef, commit: metadata.headCommit },
    repo: walkthrough.repos.map(({ id }) => id).join(', '),
    project: metadata.project,
    stories,
    pieceCount: stories.reduce((sum, { pieces }) => sum + pieces.length, 0),
    lines: sumLines(stories.map(({ lines }) => lines)),
    facts,
    gaps,
    trees,
    mapFacts: mapFacts(facts, trees),
    runWarnings: metadata.warnings,
    unplaced: walkthrough.unclassifiedChanges.map((change) => ({
      change,
      place: placeOf(change),
      lines: countChangedLines(change.hunks),
    })),
    setAside: setAsideGroups(reviewPackage, stories),
  };
}
