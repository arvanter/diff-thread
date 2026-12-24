import type { JSX } from 'react';
import { Dot } from '../dot.js';
import { LineCounts } from '../line-counts.js';
import type { CodeRef } from '../model/code-refs.js';
import { WARNING_KINDS } from '../model/facts.js';
import { hasFact } from '../model/map-facts.js';
import type { Piece } from '../model/stories.js';
import { MapNodeKind, type MapLink, type MapNode } from '../model/story-tree.js';
import { SourceText } from '../source-text.js';
import { cardLabel } from './card-label.js';
import {
  NAME_LINE_HEIGHT,
  ROW_HEIGHTS,
  RowKind,
  cardText,
  type CardMode,
  type CardRow,
  type CutText,
} from './card-text.js';
import type { PlacedCard } from './layout.js';
import { elementIdOf, type MapSpot, type MapState } from './map-state.js';
import { NameLines } from './name-lines.js';

const NO_LINES = { added: 0, removed: 0 };

const Cut = ({ text: { shown, whole } }: { text: CutText }): JSX.Element => (
  <span {...(shown === whole ? {} : { title: whole })}>
    <SourceText>{shown}</SourceText>
  </span>
);

const RowContent = ({ row }: { row: CardRow }): JSX.Element => {
  switch (row.kind) {
    case RowKind.place:
      return <Cut text={row.place} />;
    case RowKind.change:
      return (
        <>
          <span className="card-words">{row.words}</span>
          <LineCounts lines={row.lines} />
        </>
      );
    case RowKind.words:
      return <>{row.words}</>;
    case RowKind.fact:
      return <span className="chip chip-plain">{row.words}</span>;
    case RowKind.warning:
      return (
        <span className="chip">
          {row.words}
          {row.gap === undefined ? null : <Cut text={row.gap} />}
        </span>
      );
  }
};

const CardFace = ({ node, mode }: { node: MapNode; mode: CardMode }): JSX.Element => {
  const { part, name, rows } = cardText(node, mode);
  const isWarned = WARNING_KINDS.some((kind) => hasFact(node, kind));

  return (
    <span aria-hidden="true" className="card-face">
      <span className="card-top">
        <NameLines part={part} {...name} lineHeight={NAME_LINE_HEIGHT} />
        {node.kind === MapNodeKind.changed || isWarned ? (
          <Dot lines={node.code.piece?.lines ?? NO_LINES} isWarned={isWarned} isSmall />
        ) : null}
      </span>
      {rows.map((row, index) => (
        <span
          key={index}
          className={`card-row card-row-${row.kind}`}
          style={{ height: ROW_HEIGHTS[row.kind] }}
        >
          <RowContent row={row} />
        </span>
      ))}
    </span>
  );
};

export interface CardActions {
  /** Goes to the card of a piece that another story shows. */
  onGoTo: (piece: Piece) => void;
  onOpen: (code: CodeRef, card: MapSpot) => void;
  onFocus: (spot: MapSpot, element: Element) => void;
}

interface CardProps extends CardActions {
  card: PlacedCard;
  storyNumber: number;
  state: MapState;
  /** Whether its code is the one that is open beside the map. */
  isOpened: boolean;
  otherLinks: readonly MapLink[];
}

export const Card = ({
  card,
  storyNumber,
  state: { mode, shownFact },
  isOpened,
  otherLinks,
  onGoTo,
  onOpen,
  onFocus,
}: CardProps): JSX.Element => {
  const { node, x, y, width, height } = card;
  const { kind, code } = node;
  const spot = { story: storyNumber, card: node.id };

  return (
    <button
      type="button"
      id={elementIdOf(spot)}
      className="card"
      style={{ left: x, top: y, width, height }}
      aria-label={cardLabel(node, { mode, shownFact, otherLinks })}
      aria-current={isOpened ? true : undefined}
      data-kind={kind}
      data-has-fact={shownFact === undefined ? undefined : hasFact(node, shownFact)}
      onClick={() => {
        if (kind === MapNodeKind.tag && code.piece !== undefined) {
          onGoTo(code.piece);
        } else {
          onOpen(code, spot);
        }
      }}
      onFocus={({ currentTarget }) => {
        onFocus(spot, currentTarget);
      }}
    >
      <CardFace node={node} mode={mode} />
    </button>
  );
};
