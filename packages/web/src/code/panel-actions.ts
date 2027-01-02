import { useCallback } from 'react';
import type { CardActions } from '../map/card.js';
import type { PageMemory } from '../app/page-memory.js';
import {
  cardOf,
  follow,
  goOn,
  keepInSight,
  leaveGroups,
  pick,
  stayAt,
  type LineSpot,
  type MapSpot,
  type MapTarget,
} from '../map/map-state.js';
import { codeOf, type CodeRef } from '../model/code-refs.js';
import type { LinkedCards } from '../model/card-links.js';
import type { GroupFile } from '../model/file-groups.js';
import type { CodeSpot } from '../model/code-spots.js';
import { itemAfter } from '../model/collections.js';
import type { Connection } from '../model/connections.js';
import { PickedKind, linksOfLine, type PickedLine } from '../model/paths.js';
import type { PlacedCode } from '../model/placed-code.js';
import type { Review } from '../model/review.js';
import type { Piece } from '../model/stories.js';
import type { MapLink } from '../model/story-tree.js';
import type { Turn } from '../model/turn.js';
import {
  PanelLayout,
  closePanel,
  followCode,
  goBack,
  goOnTo,
  lineEndBeside,
  nextPlace,
  openCode,
  openInFile,
  openLine,
  openReadingOrder,
  openStep,
  pickedIn,
  showCircle,
  showColumns,
  startAt,
  toggleFull,
  type CodeGoal,
  type PanelState,
} from './panel-state.js';
import type { Columns } from './table-rows.js';

type Memory = Pick<PageMemory, 'panel' | 'change' | 'changePanel'>;
type Trees = Pick<Review, 'trees'>;
type TreesAndLinks = Pick<Review, 'trees' | 'details'>;

function goalOf({ trees }: Trees, code: CodeRef, nearStory?: number): CodeGoal {
  const card = cardOf(trees, code, nearStory);

  return { code, ...(card === undefined ? {} : { card }) };
}

/** The code that uses the other, at the first place where it does or at another one. */
function goalOfLink(
  trees: Trees,
  link: Connection,
  { nearStory, spot = link.places[0]?.spot }: { nearStory?: number; spot?: CodeSpot },
): CodeGoal {
  return {
    ...goalOf(trees, link.from, nearStory),
    link,
    ...(spot === undefined ? {} : { spot }),
  };
}

function goalInFile(file: GroupFile, { node: { code, id }, story }: PlacedCode): CodeGoal {
  return { code, card: { story, card: id }, file };
}

function pickedLine(line: PickedLine['line']): PickedLine {
  return { kind: PickedKind.groups, line };
}

/** Where a link runs through unchanged code, its first step is what opens. */
function goalInLine(trees: Trees, line: PickedLine['line'], link: LinkedCards): CodeGoal {
  return {
    ...goalOfLink(trees, link.toOpen, { nearStory: link.from.story }),
    picked: { ...pickedLine(line), only: link },
  };
}

/** The one with the code of its first link. */
function firstCardOf(trees: Trees, line: PickedLine['line']): MapSpot | undefined {
  const [link] = linksOfLine(pickedLine(line));

  return link && goalInLine(trees, line, link).card;
}

/** The pick on the map is always the code that opened last, unless a file or a line was pressed there. */
function goAlong(
  change: PageMemory['change'],
  step: CodeGoal | undefined,
  goTo: typeof follow = follow,
): void {
  if (step !== undefined) {
    change((state) => {
      const next = pick(state, pickedIn(step));

      return step.card === undefined ? next : goTo(next, step.card);
    });
  }
}

/** The same function for as long as the page is open, so that the map isn't drawn again for it. */
function useOpenCard({ change, changePanel }: Memory): CardActions['onOpen'] {
  return useCallback(
    (code, card, circle) => {
      const goal = { code, card, ...(circle === undefined ? {} : { circle }) };

      changePanel((panel) => openCode(panel, goal));
      goAlong(change, goal);
    },
    [change, changePanel],
  );
}

/** The same function for as long as the page is open. The map doesn’t move to what is pressed on it. */
function useOpenFile({ change, changePanel }: Memory): MapActions['onOpenFile'] {
  return useCallback(
    (file) => {
      const [first] = file.cards;

      if (first !== undefined) {
        const goal = goalInFile(file, first);

        changePanel((panel) => openCode(panel, goal));
        change((state) => pick(state, { kind: PickedKind.file, file }));
      }
    },
    [change, changePanel],
  );
}

/** The same function for as long as the page is open, as for a file. */
function useOpenCardInBox({ change, changePanel }: Memory): MapActions['onOpenCardInBox'] {
  return useCallback(
    ({ node: { code, id }, story }) => {
      changePanel((panel) => openCode(panel, { code, card: { story, card: id } }));
      change((state) => pick(state, { kind: PickedKind.code, code }));
    },
    [change, changePanel],
  );
}

/** What opens the use behind a line of the map, which leads the other way from a shared template. */
export type LineOpener = (line: MapLink, storyNumber: number) => void;

/** The same function for as long as the page is open, as for a card. */
function useOpenLine(
  { trees, details }: TreesAndLinks,
  { change, changePanel }: Memory,
): LineOpener {
  return useCallback(
    ({ from: { code: from }, to: { code: to } }, storyNumber) => {
      const link = details.connection(from, to) ?? details.connection(to, from);

      if (link !== undefined) {
        const goal = goalOfLink({ trees }, link, { nearStory: storyNumber });

        changePanel((panel) => openCode(panel, goal));
        goAlong(change, goal);
      }
    },
    [trees, details, change, changePanel],
  );
}

/** For a line between boxes or files: opens its one link, or lists them all. The keyboard says at which end. */
export type GroupLineOpener = (line: PickedLine['line'], lineEnd?: LineSpot) => void;

/** The same function for as long as the page is open, as for a file. */
function useOpenGroupLine({ trees }: Trees, { change, changePanel }: Memory): GroupLineOpener {
  return useCallback(
    (line, lineEnd) => {
      const [link, another] = linksOfLine(pickedLine(line));

      if (link !== undefined && another === undefined) {
        const goal = {
          ...goalInLine({ trees }, line, link),
          ...(lineEnd === undefined ? {} : { lineEnd }),
        };

        changePanel((panel) => openCode(panel, goal));
        change((state) => pick(state, pickedIn(goal)));
      } else {
        changePanel((panel) => openLine(panel, line, lineEnd));
        change((state) => pick(state, pickedLine(line)));
      }
    },
    [trees, change, changePanel],
  );
}

/** From a list beside the map, which moves so far that one end of the line is in sight. */
function useOpenLineFromList(
  { trees }: Trees,
  { change }: Memory,
  onOpenGroupLine: GroupLineOpener,
): MapActions['onOpenLineFromList'] {
  return useCallback(
    (line) => {
      onOpenGroupLine(line);
      change((state) => keepInSight(state, firstCardOf({ trees }, line)));
    },
    [trees, change, onOpenGroupLine],
  );
}

export interface MapActions {
  onOpen: CardActions['onOpen'];
  onOpenFile: (file: GroupFile) => void;
  onOpenCardInBox: (card: PlacedCode) => void;
  onOpenLine: LineOpener;
  onOpenGroupLine: GroupLineOpener;
  onOpenLineFromList: (line: PickedLine['line']) => void;
}

export function useMapActions(review: TreesAndLinks, memory: Memory): MapActions {
  const onOpenGroupLine = useOpenGroupLine(review, memory);

  return {
    onOpen: useOpenCard(memory),
    onOpenFile: useOpenFile(memory),
    onOpenCardInBox: useOpenCardInBox(memory),
    onOpenLine: useOpenLine(review, memory),
    onOpenGroupLine,
    onOpenLineFromList: useOpenLineFromList(review, memory, onOpenGroupLine),
  };
}

/** For links in other sections: the code opens beside the map, at that place in it. */
export type CodeOpener = (code: CodeRef, spot?: CodeSpot) => void;

function openBeside({ change, changePanel }: Memory, goal: CodeGoal): void {
  changePanel((before) => openCode(before, goal, PanelLayout.beside));
  goAlong(change, goal);
}

export function codeOpener(trees: Trees, memory: Memory): CodeOpener {
  return (code, spot) => {
    openBeside(memory, { ...goalOf(trees, code), ...(spot === undefined ? {} : { spot }) });
  };
}

/** For a circle in another section, which closes at this code. */
export type CircleOpener = (code: CodeRef, circle: readonly CodeRef[]) => void;

export function circleOpener(trees: Trees, memory: Memory): CircleOpener {
  return (code, circle) => {
    memory.change(leaveGroups);
    openBeside(memory, { ...goalOf(trees, code), circle });
  };
}

export interface CardGoal extends PlacedCode {
  /** Whether its code opens in a closed panel too. */
  isStart: boolean;
}

/** Picks it, brings it into the middle area of the map, and shows its code in a panel that is open. */
export function goToCard(
  trees: Trees,
  { change, changePanel }: Memory,
  { node, story, isStart }: CardGoal,
): void {
  const goal = goalOf(trees, node.code, story);

  changePanel((before) => (isStart ? startAt : goOnTo)(before, goal));
  goAlong(change, goal, goOn);
}

export interface PanelActions {
  /** Opens a piece that isn't linked to from the open code. */
  open: (piece: Piece) => void;
  /** Opens a piece from the list of a file. */
  openInFile: (file: GroupFile, piece: PlacedCode) => void;
  /** Opens a link of the line whose links are listed. */
  openInLine: (link: LinkedCards) => void;
  /** Opens code that the open code leads to. */
  follow: (code: CodeRef) => void;
  /** Opens the use of one piece of code by another, at its first place unless another is given. */
  followLink: (from: CodeRef, to: CodeRef, spot?: CodeSpot) => void;
  /** Opens a circle that closes at the open code. */
  followCircle: (circle: readonly CodeRef[]) => void;
  /** To the next place of the link that is open, or back to the one before. */
  goToPlace: (turn: Turn) => void;
  /** To the next circle that closes at the same code, or back to the one before. */
  goToCircle: (turn: Turn) => void;
  back: () => void;
  showOrder: () => void;
  /** To full screen, and back to the place next to the map. */
  toggleFull: () => void;
  showColumns: (columns: Columns) => void;
  close: () => void;
}

/** Round after the last one. */
function circleAfter(
  { details }: TreesAndLinks,
  { code, circle }: CodeGoal,
  turn: Turn,
): readonly CodeRef[] | undefined {
  const circles = details.notesOn(code).circles ?? [];
  const index = circles.findIndex((other) => other === circle);

  return itemAfter(circles, index, turn);
}

type Followers = Pick<PanelActions, 'follow' | 'followLink' | 'followCircle'>;

/** To what the open code leads to. */
function followers(review: TreesAndLinks, { panel, change, changePanel }: Memory): Followers {
  const step = openStep(panel);
  const openedCard = step?.card;

  const goOn = (goal: CodeGoal): void => {
    changePanel((before) => followCode(before, goal));
    goAlong(change, goal);
  };

  return {
    follow: (code) => {
      goOn(goalOf(review, code, openedCard?.story));
    },
    followLink: (from, to, spot) => {
      const link = review.details.connection(from, to);

      if (link !== undefined) {
        goOn(
          goalOfLink(review, link, {
            ...(openedCard === undefined ? {} : { nearStory: openedCard.story }),
            ...(spot === undefined ? {} : { spot }),
          }),
        );
      }
    },
    followCircle: (circle) => {
      if (step !== undefined) {
        const { code, card } = step;

        goOn({ code, circle, ...(card === undefined ? {} : { card }) });
      }
    },
  };
}

function stepsOnTrail(
  review: TreesAndLinks,
  { panel, change, changePanel }: Memory,
): Pick<PanelActions, 'openInLine' | 'back'> {
  const line = panel.openLine?.line;
  const before = panel.trail.at(-2);

  return {
    openInLine: (link) => {
      if (line !== undefined) {
        const goal = goalInLine(review, line, link);

        changePanel((state) => followCode(state, goal));
        goAlong(change, goal);
      }
    },
    back: () => {
      changePanel(goBack);
      goAlong(change, before);

      if (before === undefined && line !== undefined) {
        change((state) => pick(state, pickedLine(line)));
      }
    },
  };
}

/** What the map goes to when the panel closes. Without open code it is a line that the keyboard opened. */
function wayBack(trees: Trees, panel: PanelState): MapTarget | undefined {
  const lineEnd = lineEndBeside(panel);
  const card = openStep(panel)?.card ?? (lineEnd && firstCardOf(trees, lineEnd.line));

  return card && { ...card, ...(lineEnd === undefined ? {} : { inBoxes: lineEnd }) };
}

export function panelActions(review: TreesAndLinks, memory: Memory): PanelActions {
  const { panel, change, changePanel } = memory;
  const step = openStep(panel);

  return {
    ...followers(review, memory),
    ...stepsOnTrail(review, memory),
    open: (piece) => {
      const goal = goalOf(review, codeOf(piece));

      changePanel((before) => openCode(before, goal));
      goAlong(change, goal);
    },
    openInFile: (file, piece) => {
      const goal = goalInFile(file, piece);

      changePanel((before) => openInFile(before, goal));
      goAlong(change, goal);
    },
    goToPlace: (turn) => {
      changePanel((before) => nextPlace(before, turn));

      if (step !== undefined) {
        change((state) => pick(state, pickedIn(step)));
      }
    },
    goToCircle: (turn) => {
      const circle = step && circleAfter(review, step, turn);

      if (circle !== undefined) {
        changePanel((before) => showCircle(before, circle));
        change((state) => pick(state, { kind: PickedKind.circle, circle }));
      }
    },
    showOrder: () => {
      changePanel(openReadingOrder);
    },
    toggleFull: () => {
      changePanel(toggleFull);
    },
    showColumns: (columns) => {
      changePanel((before) => showColumns(before, columns));
    },
    close: () => {
      const target = wayBack(review, panel);

      changePanel(closePanel);

      if (target !== undefined) {
        change((state) => stayAt(state, target));
      }
    },
  };
}
