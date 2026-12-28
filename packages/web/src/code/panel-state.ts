import type { RefObject } from 'react';
import type { LineSpot, MapSpot } from '../map/map-state.js';
import type { CodeFile } from '../model/code-files.js';
import type { CodeRef } from '../model/code-refs.js';
import type { CodeRow } from '../model/code-rows.js';
import type { CodeSpot } from '../model/code-spots.js';
import { itemAfter } from '../model/collections.js';
import type { Connection } from '../model/connections.js';
import type { GroupFile } from '../model/file-groups.js';
import type { GroupLink } from '../model/group-links.js';
import { PickedKind, type Picked, type PickedLine } from '../model/paths.js';
import type { RowRun } from '../model/row-runs.js';
import type { Piece, ReviewStory } from '../model/stories.js';
import type { CodePlace } from './code-place.js';
import { withRows, type ShownRows } from './shown-rows.js';
import { Columns } from './table-rows.js';

export const PanelLayout = {
  closed: 'closed',
  /** Next to the map, or below it in a narrow window. */
  beside: 'beside',
  /** Instead of the map. */
  full: 'full',
} as const;

export type PanelLayout = (typeof PanelLayout)[keyof typeof PanelLayout];

type OpenLayout = Exclude<PanelLayout, typeof PanelLayout.closed>;

/** To another place of a link, or another circle. */
export const Turn = { next: 1, previous: -1 } as const;

export type Turn = (typeof Turn)[keyof typeof Turn];

/** What the reviewer wants to see. */
export interface CodeGoal {
  code: CodeRef;
  /** How it uses other code, when it is opened for that. */
  link?: Connection;
  /** The circle that is shown in place of `code`, where it closes. */
  circle?: readonly CodeRef[];
  /** The place in the code to go to, such as a gap. */
  spot?: CodeSpot;
  /** Absent when the map has no card for it. */
  card?: MapSpot;
  /** The file it was opened with, whose pieces are listed beside it. */
  file?: GroupFile;
  /** Where the keyboard opened the line with this one link. */
  lineEnd?: LineSpot;
  /** The line of the map that `link` was opened from, which stands out there in its place. */
  picked?: PickedLine;
}

export interface PanelStep extends CodeGoal {
  shown: ShownRows;
  /** The long lines that are shown as a whole. */
  wholeLines: ReadonlySet<CodeRow>;
  /** Where the reviewer is in the code; empty until it is first drawn. */
  placeRef: RefObject<CodePlace | undefined>;
}

export interface OpenList {
  /** Where the reviewer is in the list; empty until it is first drawn. */
  placeRef: RefObject<CodePlace | undefined>;
}

/** A line of the map whose links are listed. */
export interface OpenLine extends OpenList {
  line: GroupLink;
  /** Where the keyboard opened it. */
  lineEnd?: LineSpot;
}

export interface PanelState {
  layout: PanelLayout;
  columns: Readonly<Record<OpenLayout, Columns>>;
  /** How the reviewer came to the open code, which is the last; empty while the reading order or a list is open. */
  trail: readonly PanelStep[];
  /** What the button for a list of the map opens; absent while that isn’t open. */
  list?: OpenList;
  /** Lies below the code that is opened from its list, so that the way back leads there. */
  openLine?: OpenLine;
  /** The last changed piece that was opened, which may be open still. */
  lastPiece?: Piece;
  /** Whether what is there now still has to get the focus: the code, the reading order, or the button for it. */
  isFocusDue: boolean;
  /** Whether the page stays where it is then, because what was pressed for it is still in sight. */
  isPageStill?: true;
  /** Whether the focus is due at the button of the list, which was open last. */
  isDueAtListButton?: true;
}

export const FIRST_PANEL_STATE: PanelState = {
  layout: PanelLayout.closed,
  columns: { [PanelLayout.beside]: Columns.one, [PanelLayout.full]: Columns.two },
  trail: [],
  isFocusDue: false,
};

/** The line of the map whose links are listed, or whose only link is open. */
export function lineBeside(state: PanelState): GroupLink | undefined {
  const step = openStep(state);

  return step === undefined || state.openLine === undefined
    ? (step?.picked?.line ?? state.openLine?.line)
    : undefined;
}

/** Where the keyboard opened the line whose links are listed, or whose link is open. */
export function lineEndBeside(state: PanelState): LineSpot | undefined {
  const step = openStep(state);
  const { lineEnd } = state.openLine ?? step ?? {};

  return step === undefined || step.picked !== undefined ? lineEnd : undefined;
}

export function openStep({ trail }: PanelState): PanelStep | undefined {
  return trail.at(-1);
}

/** What stands out on the map while it is open. */
export function pickedIn({ code, link, circle, picked }: CodeGoal): Picked {
  if (picked !== undefined) {
    return picked;
  }

  if (circle !== undefined) {
    return { kind: PickedKind.circle, circle };
  }

  return link === undefined
    ? { kind: PickedKind.code, code }
    : { kind: PickedKind.link, from: link.from, to: link.to };
}

function openLayout({ layout }: PanelState): OpenLayout {
  return layout === PanelLayout.closed ? PanelLayout.beside : layout;
}

function firstStep(goal: CodeGoal): PanelStep {
  return { ...goal, shown: new Map(), wholeLines: new Set(), placeRef: { current: undefined } };
}

function withoutList({
  list: _list,
  isDueAtListButton: _isDue,
  isPageStill: _isStill,
  ...state
}: PanelState): PanelState {
  return state;
}

function withoutLine({ openLine: _openLine, ...state }: PanelState): PanelState {
  return state;
}

function withTrail(state: PanelState, trail: readonly PanelStep[]): PanelState {
  const piece = trail.at(-1)?.code.piece;

  return {
    ...withoutList(state),
    layout: openLayout(state),
    trail,
    ...(piece === undefined ? {} : { lastPiece: piece }),
    isFocusDue: true,
  };
}

/** Opens code that isn't the next step from other code. */
export function openCode(
  state: PanelState,
  goal: CodeGoal,
  layout = openLayout(state),
): PanelState {
  return withTrail({ ...withoutLine(state), layout }, [firstStep(goal)]);
}

/** Opens another piece from the list of a file, which stays. */
export function openInFile(state: PanelState, goal: CodeGoal): PanelState {
  return { ...openCode(state, goal), isPageStill: true };
}

export function followCode(state: PanelState, goal: CodeGoal): PanelState {
  return withTrail(state, [...state.trail, firstStep(goal)]);
}

export function goBack(state: PanelState): PanelState {
  return withTrail(state, state.trail.slice(0, -1));
}

export function openReadingOrder(state: PanelState): PanelState {
  return withTrail(withoutLine(state), []);
}

export function openList(state: PanelState): PanelState {
  return { ...openReadingOrder(state), list: { placeRef: { current: undefined } } };
}

/** Lists its links. The list that is there already stays where it was scrolled to. */
export function openLine(state: PanelState, line: GroupLink, lineEnd?: LineSpot): PanelState {
  const { openLine: before } = state;
  const placeRef = before?.line === line ? before.placeRef : { current: undefined };

  return {
    ...withTrail(state, []),
    openLine: { line, placeRef, ...(lineEnd === undefined ? {} : { lineEnd }) },
  };
}

export function closePanel(state: PanelState): PanelState {
  return {
    ...withoutList(withoutLine(state)),
    layout: PanelLayout.closed,
    trail: [],
    isFocusDue: openStep(state)?.card === undefined && lineEndBeside(state) === undefined,
    ...(state.list === undefined ? {} : { isDueAtListButton: true }),
  };
}

export function toggleFull(state: PanelState): PanelState {
  const isFull = state.layout === PanelLayout.full;

  return { ...state, layout: isFull ? PanelLayout.beside : PanelLayout.full };
}

/** For what is only on the map. */
export function leaveFull(state: PanelState): PanelState {
  return state.layout === PanelLayout.full ? toggleFull(state) : state;
}

export function columnsIn(state: PanelState): Columns {
  return state.columns[openLayout(state)];
}

export function showColumns(state: PanelState, columns: Columns): PanelState {
  return { ...state, columns: { ...state.columns, [openLayout(state)]: columns } };
}

function withOpenStep(state: PanelState, change: (step: PanelStep) => PanelStep): PanelState {
  const last = state.trail.length - 1;

  return {
    ...state,
    trail: state.trail.map((step, index) => (index < last ? step : change(step))),
  };
}

/** Of a file of the open code. */
export function showMore(state: PanelState, file: CodeFile, rows?: readonly RowRun[]): PanelState {
  return withOpenStep(state, (step) => ({ ...step, shown: withRows(step.shown, file, rows) }));
}

export function showWholeLine(state: PanelState, line: CodeRow): PanelState {
  return withOpenStep(state, (step) => ({
    ...step,
    wholeLines: new Set([...step.wholeLines, line]),
  }));
}

/** Goes on or back to another place of the link that is open, and round after the last one. */
export function nextPlace(state: PanelState, turn: Turn): PanelState {
  const { link, spot } = openStep(state) ?? {};
  const places = link?.places ?? [];
  const index = places.findIndex((place) => place.spot === spot);
  const next = itemAfter(places, index, turn);

  return next === undefined
    ? state
    : withOpenStep(state, (step) => ({
        ...step,
        spot: next.spot,
        placeRef: { current: undefined },
      }));
}

/** In place of the circle that is open. */
export function showCircle(state: PanelState, circle: readonly CodeRef[]): PanelState {
  return withOpenStep(state, (step) => ({ ...step, circle, placeRef: { current: undefined } }));
}

export function giveFocus(state: PanelState): PanelState {
  return { ...state, isFocusDue: false };
}

/** The pieces before and after the last one that was opened, across stories. */
export function neighbours(
  stories: readonly ReviewStory[],
  { lastPiece }: PanelState,
): { previous?: Piece; next?: Piece } {
  const pieces = stories.flatMap((story) => story.pieces);
  const index = lastPiece === undefined ? -1 : pieces.indexOf(lastPiece);
  const [previous, next] = [pieces[index - 1], pieces[index + 1]];

  return {
    ...(previous === undefined ? {} : { previous }),
    ...(next === undefined ? {} : { next }),
  };
}
