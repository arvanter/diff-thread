import { StoryStepType, type Story, type SymbolChange } from '@diffthread/core/types';
import { countChangedLines, sumLines, type ChangedLines } from './changed-lines.js';
import { placeOf, type Place } from './places.js';

export interface Piece {
  change: SymbolChange;
  place: Place;
  lines: ChangedLines;
  storyNumber: number;
}

export interface ReviewStory {
  number: number;
  first: Piece;
  pieces: Piece[];
  lines: ChangedLines;
  /** Numbers of the stories that show code this one uses. */
  leadsInto: number[];
  /** Numbers of the stories that use code this one shows. */
  usedBy: number[];
}

function piecesOf(story: Story, storyNumber: number): Piece[] {
  return story.steps.flatMap((step) => {
    if (step.type !== StoryStepType.full) {
      return [];
    }

    const change = step.step.symbolChange;

    return [
      { change, place: placeOf(change), lines: countChangedLines(change.hunks), storyNumber },
    ];
  });
}

function storiesLedInto(story: Story): number[] {
  const numbers = story.steps.flatMap((step) =>
    step.type === StoryStepType.sharedRef ? [step.renderedInStoryIndex + 1] : [],
  );

  return [...new Set(numbers)].sort((left, right) => left - right);
}

export function storiesOf(stories: readonly Story[]): ReviewStory[] {
  const ledInto = stories.map(storiesLedInto);

  return stories.map((story, index) => {
    const number = index + 1;
    const pieces = piecesOf(story, number);
    const [first] = pieces;

    if (first === undefined) {
      throw new Error(`Story ${String(number)} shows no piece of code in full.`);
    }

    return {
      number,
      first,
      pieces,
      lines: sumLines(pieces.map(({ lines }) => lines)),
      leadsInto: ledInto[index] ?? [],
      usedBy: ledInto.flatMap((numbers, from) => (numbers.includes(number) ? [from + 1] : [])),
    };
  });
}
