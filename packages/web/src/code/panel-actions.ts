import { useCallback } from 'react';
import type { CardActions } from '../map/card.js';
import type { PageMemory } from '../page-memory.js';
import { cardOf, comeBack, follow, type MapSpot } from '../map/map-state.js';
import { codeOf, type CodeRef } from '../model/code-refs.js';
import type { CodeSpot } from '../model/code-spots.js';
import type { Review } from '../model/review.js';
import type { Piece } from '../model/stories.js';
import {
  PanelLayout,
  closePanel,
  followCode,
  goBack,
  openCode,
  openReadingOrder,
  openStep,
  showColumns,
  toggleFull,
  type CodeGoal,
} from './panel-state.js';
import type { Columns } from './table-rows.js';

type Memory = Pick<PageMemory, 'panel' | 'change' | 'changePanel'>;
type Trees = Pick<Review, 'trees'>;

function goalOf({ trees }: Trees, code: CodeRef, nearStory?: number): CodeGoal {
  const card = cardOf(trees, code, nearStory);

  return { code, ...(card === undefined ? {} : { card }) };
}

function goAlong(change: PageMemory['change'], card: MapSpot | undefined): void {
  if (card !== undefined) {
    change((state) => follow(state, card));
  }
}

/** The same function for as long as the page is open, so that the map isn't drawn again for it. */
export function useOpenCard({ change, changePanel }: Memory): CardActions['onOpen'] {
  return useCallback(
    (code, card) => {
      changePanel((panel) => openCode(panel, { code, card }));
      change((state) => follow(state, card));
    },
    [change, changePanel],
  );
}

/** For links in other sections: the code opens beside the map, at that place in it. */
export type CodeOpener = (code: CodeRef, spot?: CodeSpot) => void;

export function codeOpener(trees: Trees, { change, changePanel }: Memory): CodeOpener {
  return (code, spot) => {
    const goal = { ...goalOf(trees, code), ...(spot === undefined ? {} : { spot }) };

    changePanel((before) => openCode(before, goal, PanelLayout.beside));
    goAlong(change, goal.card);
  };
}

export interface PanelActions {
  /** Opens a piece that isn't linked to from the open code. */
  open: (piece: Piece) => void;
  /** Opens code that the open code leads to. */
  follow: (code: CodeRef) => void;
  back: () => void;
  showOrder: () => void;
  /** To full screen, and back to the place next to the map. */
  toggleFull: () => void;
  showColumns: (columns: Columns) => void;
  close: () => void;
}

export function panelActions(trees: Trees, { panel, change, changePanel }: Memory): PanelActions {
  const openedCard = openStep(panel)?.card;

  return {
    open: (piece) => {
      const goal = goalOf(trees, codeOf(piece));

      changePanel((before) => openCode(before, goal));
      goAlong(change, goal.card);
    },
    follow: (code) => {
      const goal = goalOf(trees, code, openedCard?.story);

      changePanel((before) => followCode(before, goal));
      goAlong(change, goal.card);
    },
    back: () => {
      changePanel(goBack);
      goAlong(change, panel.trail.at(-2)?.card);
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
      changePanel(closePanel);

      if (openedCard !== undefined) {
        change((state) => comeBack(state, openedCard));
      }
    },
  };
}
