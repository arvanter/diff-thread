import type { FactKind } from '@diffthread/core/types';
import type { JSX, ReactNode } from 'react';
import { amount, amountOfLines } from '../text/amounts.js';
import { LineCounts } from '../ui/line-counts.js';
import { countWithFact } from '../model/map-facts.js';
import type { ReviewStory } from '../model/stories.js';
import type { MapNode } from '../model/story-tree.js';
import { SIZE_LINE_HEIGHT, cardsWith } from './box-text.js';

interface BoxSizeProps extends Pick<ReviewStory, 'pieces' | 'lines'> {
  /** Its cards that count for `countedFact`. */
  nodes: readonly MapNode[];
  /** Absent when the box says how much of the change is in it. */
  countedFact: FactKind | undefined;
}

/** How much of the change is in a box, or how many of its cards have a fact. */
export const BoxSize = ({ pieces, lines, nodes, countedFact }: BoxSizeProps): JSX.Element =>
  countedFact === undefined ? (
    <>
      {amount(pieces.length, 'piece')}, <LineCounts lines={lines} />
      <span className="visually-hidden">{amountOfLines(lines)}</span>
    </>
  ) : (
    <>{cardsWith(countedFact, countWithFact(nodes, countedFact))}</>
  );

export const SizeLine = ({ children }: { children: ReactNode }): JSX.Element => (
  <p className="story-size" style={{ height: SIZE_LINE_HEIGHT }}>
    {children}
  </p>
);
