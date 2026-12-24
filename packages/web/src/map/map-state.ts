import type { FactKind } from '@diffthread/core/types';
import { codeKey, type CodeRef } from '../model/code-refs.js';
import { PickedKind, type Picked } from '../model/paths.js';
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

/** The id of the text that says how much of the map is lit. */
export const STATUS_ID = 'map-status';

/** The id of the part of the map that moves. */
export const MAP_ID = 'map-moving';

/** The id of what a screen reader says of a card that is on the path. */
export const ON_PATH_ID = 'map-on-path';

export function elementIdOf({ story, card }: MapSpot): string {
  return `map-${card ?? String(story)}`;
}

/** How the map goes to a spot. */
export const Arrival = {
  /** Large enough to read, with the focus. */
  visit: 'visit',
  /** With the focus, at the zoom it has. */
  comeBack: 'come-back',
  /** Without the focus, at the zoom it has. */
  follow: 'follow',
} as const;

export type Arrival = (typeof Arrival)[keyof typeof Arrival];

export interface MapState {
  /** What the reviewer follows: its path stands out, and the rest is dimmed. */
  picked?: Picked;
  openStories: ReadonlySet<number>;
  mode: CardMode;
  /** The only kind of fact whose cards are not dimmed. */
  shownFact?: FactKind;
  areOthersShown: boolean;
  /** Where the map still has to go. */
  target?: MapSpot;
  arrival?: Arrival;
}

const MOST_PIECES_OPENED = 20;

export function isStoryPicked({ picked }: MapState, story: ReviewStory): boolean {
  return picked?.kind === PickedKind.story && picked.story === story;
}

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

function isSameLink(before: Picked | undefined, picked: Picked): boolean {
  return (
    before?.kind === PickedKind.link &&
    picked.kind === PickedKind.link &&
    before.from === picked.from &&
    before.to === picked.to
  );
}

/** The same state for the link that is picked already, as when only its place changes. */
export function pick(state: MapState, picked: Picked): MapState {
  return isSameLink(state.picked, picked) ? state : { ...state, picked };
}

export function clearPicked(state: MapState): MapState {
  if (state.picked === undefined) {
    return state;
  }

  const { picked: _picked, ...rest } = state;

  return rest;
}

/** Follows a story, which opens it, or lets it go. */
export function togglePath(state: MapState, story: ReviewStory): MapState {
  return isStoryPicked(state, story)
    ? clearPicked(state)
    : {
        ...pick(state, { kind: PickedKind.story, story }),
        openStories: new Set([...state.openStories, story.number]),
      };
}

/** The last thing that is asked for counts, so that nothing is followed any more. */
export function showFact(state: MapState, kind: FactKind): MapState {
  return { ...clearPicked(state), shownFact: kind };
}

/**
 * Whether a card or a story stands out for the fact that is picked; undefined when that isn't asked.
 * While a path is followed, it is the path that says what is dimmed.
 */
export function factMark(
  { shownFact, picked }: MapState,
  hasShownFact: boolean,
): boolean | undefined {
  return shownFact === undefined || (picked !== undefined && !hasShownFact)
    ? undefined
    : hasShownFact;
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

/** The card for this code, in the story `near` if it has one there. */
export function cardOf(
  trees: readonly StoryTree[],
  code: CodeRef,
  near?: number,
): MapSpot | undefined {
  if (code.piece !== undefined) {
    return spotOf(trees, code.piece);
  }

  const key = codeKey(code);
  const cards = trees.flatMap(({ story, nodes }) =>
    nodes
      .filter((node) => codeKey(node.code) === key)
      .map(({ id }) => ({ story: story.number, card: id })),
  );

  return cards.find(({ story }) => story === near) ?? cards[0];
}

function moveTo(state: MapState, target: MapSpot, arrival: Arrival): MapState {
  return {
    ...state,
    openStories: new Set([...state.openStories, target.story]),
    target,
    arrival,
  };
}

export function goTo(state: MapState, target: MapSpot): MapState {
  return moveTo(state, target, Arrival.visit);
}

/** Keeps the card of the open code in sight. */
export function follow(state: MapState, card: MapSpot): MapState {
  return moveTo(state, card, Arrival.follow);
}

/** To a card, or to the title of its story if that was closed. */
export function comeBack(state: MapState, card: MapSpot): MapState {
  return { ...state, target: card, arrival: Arrival.comeBack };
}

export function arrive({ target: _target, arrival: _arrival, ...state }: MapState): MapState {
  return state;
}
