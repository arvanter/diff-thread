import type { FactKind } from '@diffthread/core/types';
import type { Review } from '../model/review.js';
import type { Piece, ReviewStory } from '../model/stories.js';
import { MapNodeKind, type StoryTree } from '../model/story-tree.js';
import { CardMode } from './card-text.js';

/** A story's title, or a card in the story. */
export interface MapSpot {
  story: number;
  /** The id of its `MapNode`. */
  card?: string;
}

/** The id of the text that says how many cards have the picked fact. */
export const STATUS_ID = 'map-status';

export function elementIdOf({ story, card }: MapSpot): string {
  return `map-${card ?? String(story)}`;
}

export interface MapState {
  openStories: ReadonlySet<number>;
  mode: CardMode;
  /** The only kind of fact whose cards are not dimmed. */
  shownFact?: FactKind;
  areOthersShown: boolean;
  /** Where the map still has to go. */
  target?: MapSpot;
}

const MOST_PIECES_OPENED = 20;

function numbersOf(stories: readonly ReviewStory[]): ReadonlySet<number> {
  return new Set(stories.map(({ number }) => number));
}

export function firstMapState({ pieceCount, stories }: Review): MapState {
  return {
    openStories: numbersOf(pieceCount > MOST_PIECES_OPENED ? [] : stories),
    mode: CardMode.compact,
    areOthersShown: false,
  };
}

export function toggleStory(state: MapState, storyNumber: number): MapState {
  const openStories = new Set(state.openStories);

  if (!openStories.delete(storyNumber)) {
    openStories.add(storyNumber);
  }

  return { ...state, openStories };
}

export function openAll(state: MapState, stories: readonly ReviewStory[]): MapState {
  return { ...state, openStories: numbersOf(stories) };
}

export function closeAll(state: MapState): MapState {
  return { ...state, openStories: numbersOf([]) };
}

export function showCards(state: MapState, mode: CardMode): MapState {
  return { ...state, mode };
}

export function showFact(state: MapState, kind: FactKind): MapState {
  return { ...state, shownFact: kind };
}

export function toggleFact(state: MapState, kind: FactKind): MapState {
  const { shownFact, ...rest } = state;

  return shownFact === kind ? rest : showFact(state, kind);
}

export function toggleOthers(state: MapState): MapState {
  return { ...state, areOthersShown: !state.areOthersShown };
}

export function spotOf(trees: readonly StoryTree[], piece: Piece): MapSpot {
  const card = trees
    .flatMap(({ nodes }) => nodes)
    .find(({ kind, code }) => kind === MapNodeKind.changed && code.piece === piece);

  return { story: piece.storyNumber, ...(card === undefined ? {} : { card: card.id }) };
}

export function goTo(state: MapState, target: MapSpot): MapState {
  return { ...state, openStories: new Set([...state.openStories, target.story]), target };
}

export function arrive({ target: _, ...state }: MapState): MapState {
  return state;
}
