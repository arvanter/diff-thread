import type { FactKind } from '@diffthread/core/types';
import { codeKey, type CodeRef } from '../model/code-refs.js';
import { isFile, type FileGroup, type GroupOrFile, type GroupSpot } from '../model/file-groups.js';
import type { Folder, FolderLevel, FolderSpot, FolderUse } from '../model/folders.js';
import { LINK_ENDS } from '../model/followed-code.js';
import type { MapFact } from '../model/map-facts.js';
import { PickedKind, type Picked, type PickedLine } from '../model/paths.js';
import type { Review } from '../model/review.js';
import { getChangedPieces } from '../model/reviewed.js';
import type { Piece, ReviewStory } from '../model/stories.js';
import { MapNodeKind, type StoryTree } from '../model/story-tree.js';
import { CardMode } from './card-text.js';

/** A story's title, or a card in the story. */
export interface MapSpot {
  story: number;
  /** The id of its `MapNode`. */
  card?: string;
}

/** The title of a box of files, a file in it, or a card in that file. */
export type FileSpot = GroupSpot | GroupOrFile;

/** Where a line ends at one of its two boxes of files, or in an opened box at one of its two files. */
export interface LineSpot extends GroupOrFile {
  line: PickedLine['line'];
}

/** The round button of a box of files, which opens and closes it. */
export interface ButtonSpot extends Pick<GroupSpot, 'group'> {
  isButton: true;
}

/** The check box of a card in an opened box, or of a file in it. */
export type CheckBoxSpot = (GroupSpot | Pick<GroupSpot, 'group' | 'file'>) & { isCheckBox: true };

export type Spot = MapSpot | FolderSpot | FileSpot | LineSpot | ButtonSpot | CheckBoxSpot;

export interface MapTarget extends MapSpot {
  /** To go to in its place on the map with boxes of files. */
  inBoxes?: LineSpot | FileSpot | ButtonSpot;
}

/** None for unchanged code, and for a file with nothing else. */
export function getCheckBoxSpot(spot: FileSpot): CheckBoxSpot | undefined {
  const { group, file } = spot;

  if (file === undefined) {
    return undefined;
  }

  const ofFile = { group, file, ...('card' in spot && { card: spot.card }) };
  const cards = 'card' in spot ? [spot.card] : file.cards;

  return getChangedPieces(cards).length === 0 ? undefined : { ...ofFile, isCheckBox: true };
}

/** The title of the box that a spot is in. */
export function titleSpot(spot: Spot): Spot {
  if ('group' in spot) {
    return { group: spot.group };
  }

  return 'folder' in spot ? { folder: spot.folder } : { story: spot.story };
}

/** The spot, and then all that it is in: the file of a card, a line or a check box, and last the title of the box. */
export function spotsFrom(spot: Spot): Spot[] {
  const fileAround =
    'file' in spot && ('card' in spot || 'line' in spot || 'isCheckBox' in spot)
      ? [{ group: spot.group, file: spot.file }]
      : [];

  return [spot, ...fileAround, titleSpot(spot)];
}

/** The id of the text that says how much of the map is lit. */
export const STATUS_ID = 'map-status';

/** The id of the part of the map that moves. */
export const MAP_ID = 'map-moving';

/** The id of what a screen reader says of a card that is on the path. */
export const ON_PATH_ID = 'map-on-path';

/** A box of files has the number of its first card, which is in no other box. */
function boxElementId({ cards: [first] }: FileGroup): string {
  return `map-group-${String(first?.order)}`;
}

function fileElementId(spot: FileSpot): string {
  const { group, file } = spot;
  const box = boxElementId(group);

  if (file === undefined) {
    return box;
  }

  const inBox = `${box}-${String(group.files.indexOf(file))}`;

  return 'card' in spot ? `${inBox}-${String(file.cards.indexOf(spot.card))}` : inBox;
}

function lineElementId({ group, file, line: { first, second } }: LineSpot): string {
  const other = first === (file ?? group) ? second : first;
  const otherEnd = isFile(other) ? { group, file: other } : { group: other };

  return `${fileElementId({ group, ...(file && { file }) })}-to-${fileElementId(otherEnd)}`;
}

export function elementIdOf(spot: Spot): string {
  if ('isButton' in spot) {
    return `${boxElementId(spot.group)}-button`;
  }

  if ('isCheckBox' in spot) {
    return `${fileElementId(spot)}-check-box`;
  }

  if ('line' in spot) {
    return lineElementId(spot);
  }

  if ('group' in spot) {
    return fileElementId(spot);
  }

  return `map-${spot.card ?? ('folder' in spot ? spot.folder.id : String(spot.story))}`;
}

/** How the map goes to a spot. */
export const Arrival = {
  /** Large enough to read, with the focus. */
  visit: 'visit',
  /** With the focus, at the zoom it has. */
  comeBack: 'come-back',
  /** With the focus, on a map that stays where it is. */
  stay: 'stay',
  /** Without the focus, at the zoom it has. */
  follow: 'follow',
  /** The same, into the middle area of the map. */
  goOn: 'go-on',
} as const;

export type Arrival = (typeof Arrival)[keyof typeof Arrival];

export const MapKind = {
  story: 'story',
  folder: 'folder',
  /** With boxes of files that mostly use each other. */
  group: 'group',
} as const;

export type MapKind = (typeof MapKind)[keyof typeof MapKind];

/** What the map remembers its place by; absent by story. */
export type MapKey = FolderLevel | typeof MapKind.group | undefined;

export interface FolderView {
  level: FolderLevel;
  /** Of all levels. */
  open: ReadonlySet<Folder>;
}

export interface MapState {
  /** The map that is shown; absent while it is the one by story. */
  shown?: Exclude<MapKind, typeof MapKind.story>;
  /** What the reviewer follows: its path stands out, and the rest is dimmed. */
  picked?: Picked;
  openStories: ReadonlySet<number>;
  mode: CardMode;
  /** The only kind of fact whose cards are not dimmed. */
  shownFact?: FactKind;
  areOthersShown: boolean;
  /** Whether the reviewer stopped the light that moves over a pick; absent while they didn't. */
  isLightOff?: true;
  /** Absent until the map was by folder once. */
  byFolder?: FolderView;
  /** The boxes of files that show their cards; absent until the room for the map says which ones do at the start. */
  openGroups?: ReadonlySet<FileGroup>;
  /** Where the map still has to go. */
  target?: MapTarget;
  arrival?: Arrival;
}

const MOST_PIECES_OPENED = 20;

export function isStoryPicked({ picked }: MapState, story: ReviewStory): boolean {
  return picked?.kind === PickedKind.story && picked.story === story;
}

function hasBoxesOpen({ pieceCount }: Review): boolean {
  return pieceCount <= MOST_PIECES_OPENED;
}

function numbersOf(stories: readonly ReviewStory[]): ReadonlySet<number> {
  return new Set(stories.map(({ number }) => number));
}

export function firstMapState(review: Review): MapState {
  return {
    shown: MapKind.group,
    openStories: numbersOf(hasBoxesOpen(review) ? review.stories : []),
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

export function shownMap({ shown }: Pick<MapState, 'shown'>): MapKind {
  return shown ?? MapKind.story;
}

function showStories({ shown: _shown, ...state }: MapState): MapState {
  return state;
}

/** The level that is on the map now; undefined while that is not by folder. */
export function shownLevel(state: Pick<MapState, 'shown' | 'byFolder'>): FolderLevel | undefined {
  return shownMap(state) === MapKind.folder ? state.byFolder?.level : undefined;
}

export function shownFacts(review: Review, state: MapState): readonly MapFact[] {
  return shownLevel(state)?.mapFacts ?? review.mapFacts;
}

function firstFolderView(review: Review): FolderView | undefined {
  const [level] = review.folderLevels;
  const folders = review.folderLevels.flatMap((each) => each.folders);

  return level && { level, open: new Set(hasBoxesOpen(review) ? folders : []) };
}

/** Between the map by story and the one by folder, which is as the reviewer left it. */
export function toggleFolders(state: MapState, review: Review): MapState {
  if (shownMap(state) === MapKind.folder) {
    return showStories(state);
  }

  const byFolder = state.byFolder ?? firstFolderView(review);

  return byFolder === undefined ? state : { ...state, shown: MapKind.folder, byFolder };
}

export function showGroups(state: MapState): MapState {
  return { ...state, shown: MapKind.group };
}

/** Opens a box of files, or closes it, on the map that shows these open. */
export function toggleGroup(
  state: MapState,
  group: FileGroup,
  shownOpen: readonly FileGroup[],
): MapState {
  const openGroups = new Set(state.openGroups ?? shownOpen);

  if (!openGroups.delete(group)) {
    openGroups.add(group);
  }

  return { ...state, openGroups };
}

/** By story in place of the boxes of files, for what these can't show; no other map is left. */
export function leaveGroups(state: MapState): MapState {
  return shownMap(state) === MapKind.group ? showStories(state) : state;
}

function changeFolders(state: MapState, change: Partial<FolderView>): MapState {
  return state.byFolder === undefined
    ? state
    : { ...state, byFolder: { ...state.byFolder, ...change } };
}

export function showLevel(state: MapState, level: FolderLevel): MapState {
  return changeFolders(state, { level });
}

export function toggleFolder(state: MapState, folder: Folder): MapState {
  const open = new Set(state.byFolder?.open);

  if (!open.delete(folder)) {
    open.add(folder);
  }

  return changeFolders(state, { open });
}

export const LevelStep = { up: -1, down: 1 } as const;

export type LevelStep = (typeof LevelStep)[keyof typeof LevelStep];

/** The level above or below the shown one; undefined at the last one, and when the map is not by folder. */
export function levelNextTo(
  review: Review,
  state: MapState,
  step: LevelStep,
): FolderLevel | undefined {
  const level = shownLevel(state);

  return level && review.folderLevels[review.folderLevels.indexOf(level) + step];
}

/** At the shown level only. */
export function openFolders(state: MapState): MapState {
  const { open = [], level } = state.byFolder ?? {};

  return changeFolders(state, { open: new Set([...open, ...(level?.folders ?? [])]) });
}

/** At the shown level only. */
export function closeFolders(state: MapState): MapState {
  const { open = [], level } = state.byFolder ?? {};

  return changeFolders(state, {
    open: new Set([...open].filter((folder) => level?.folders.includes(folder) !== true)),
  });
}

export function showCards(state: MapState, mode: CardMode): MapState {
  return { ...state, mode };
}

function heldBy(picked: Picked): readonly unknown[] | undefined {
  switch (picked.kind) {
    case PickedKind.link:
      return [picked.from, picked.to];
    case PickedKind.file:
      return [picked.file];
    case PickedKind.group:
      return [picked.group];
    case PickedKind.groups:
      return [picked.line, picked.only];
    case PickedKind.code:
      return [codeKey(picked.code)];
    case PickedKind.story:
    case PickedKind.circle:
    case PickedKind.folders:
      return undefined;
  }
}

function isSamePick(before: Picked, picked: Picked): boolean {
  const held = heldBy(before);

  return (
    before.kind === picked.kind &&
    held !== undefined &&
    heldBy(picked)?.every((value, index) => value === held[index]) === true
  );
}

/** The same state for code, a link, a file, a box or a line that is picked already, as when only its place changes. */
export function pick(state: MapState, picked: Picked): MapState {
  return state.picked !== undefined && isSamePick(state.picked, picked)
    ? state
    : { ...state, picked };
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

/** Also for the same links at another level, where the folders can have other paths. */
export function isUsePicked({ picked }: MapState, { links }: FolderUse): boolean {
  return (
    picked?.kind === PickedKind.folders &&
    picked.links.length === links.length &&
    picked.links.every((link, index) => link === links[index])
  );
}

/** Follows the links from one folder to another, or lets them go. */
export function toggleUse(state: MapState, use: FolderUse): MapState {
  const { from, to, links } = use;
  const filesOnlyAt = LINK_ENDS.filter((end) => use[end].hasFoldersInside);

  return isUsePicked(state, use)
    ? clearPicked(state)
    : pick(state, {
        kind: PickedKind.folders,
        from: from.path,
        to: to.path,
        ...(filesOnlyAt.length === 0 ? {} : { filesOnlyAt }),
        links,
      });
}

/** The last thing that is asked for counts, so that nothing is followed any more. */
export function showFact(state: MapState, kind: FactKind): MapState {
  return { ...clearPicked(leaveGroups(state)), shownFact: kind };
}

/**
 * Whether a card or a box stands out for the fact that is picked; undefined when that isn't asked.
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

export function toggleLight({ isLightOff, ...state }: MapState): MapState {
  return isLightOff === undefined ? { ...state, isLightOff: true } : state;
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

/**
 * With the box of the spot open on the map that is shown, and nothing changed on the others. The
 * same state when it is open already: a new one would place all of the map again.
 */
function withOpenBox(state: MapState, { story, card }: MapSpot): MapState {
  if (shownMap(state) === MapKind.group) {
    return state;
  }

  const level = shownLevel(state);

  if (level === undefined) {
    return state.openStories.has(story)
      ? state
      : { ...state, openStories: new Set([...state.openStories, story]) };
  }

  const open = state.byFolder?.open ?? new Set();
  const spot = level.spotOf(card);

  return spot === undefined || open.has(spot.folder)
    ? state
    : changeFolders(state, { open: new Set([...open, spot.folder]) });
}

function moveTo(state: MapState, target: MapSpot, arrival: Arrival): MapState {
  return { ...withOpenBox(state, target), target, arrival };
}

/** To a card on the map that is shown, or to a story, which is only on the map by story. */
export function goTo(state: MapState, target: MapSpot): MapState {
  return moveTo(target.card === undefined ? showStories(state) : state, target, Arrival.visit);
}

/** Keeps the card of the open code in sight, and opens its box for that. */
export function follow(state: MapState, card: MapSpot): MapState {
  return moveTo(state, card, Arrival.follow);
}

/** To the card that comes next, in the middle area of the map, and opens its box for that. */
export function goOn(state: MapState, card: MapSpot): MapState {
  return moveTo(state, card, Arrival.goOn);
}

/** Moves the map no further than it takes to see the card, or its box if that is closed. */
export function keepInSight(state: MapState, card: MapSpot | undefined): MapState {
  return card === undefined ? state : { ...state, target: card, arrival: Arrival.follow };
}

/** To a card, or to its file or the title of its box if that was closed. */
export function comeBack(state: MapState, target: MapTarget): MapState {
  return { ...state, target, arrival: Arrival.comeBack };
}

/** Gives the focus to what takes the place of what had it, and leaves the map as it is. */
export function stayAt(state: MapState, target: MapTarget): MapState {
  return { ...state, target, arrival: Arrival.stay };
}

export function arrive({ target: _target, arrival: _arrival, ...state }: MapState): MapState {
  return state;
}
