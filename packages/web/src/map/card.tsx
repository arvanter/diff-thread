import type { JSX } from 'react';
import { Chip, ChipKind } from '../ui/chip.js';
import { isDimmed } from '../ui/dimmed.js';
import { Dot } from '../ui/dot.js';
import { LineCounts } from '../ui/line-counts.js';
import type { CodeRef } from '../model/code-refs.js';
import { WARNING_KINDS } from '../model/facts.js';
import { hasFact } from '../model/map-facts.js';
import type { Piece } from '../model/stories.js';
import { MapNodeKind, type MapLink, type MapNode } from '../model/story-tree.js';
import { ReviewedSign } from '../ui/reviewed-sign.js';
import { cardLabel } from './card-label.js';
import {
  NAME_LINE_HEIGHT,
  CARD_SIDE,
  RowKind,
  cardText,
  circlePlace,
  rowHeight,
  type CardRow,
  type CardText,
} from './card-text.js';
import { CircleButton } from './circle-button.js';
import { Cut } from './cut.js';
import type { PlacedCard } from './layout.js';
import { ON_PATH_ID, elementIdOf, factMark, type MapSpot, type MapState } from './map-state.js';
import { NameLines } from './name-lines.js';

const NO_LINES = { added: 0, removed: 0 };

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
      return <Chip kind={ChipKind.fact}>{row.words}</Chip>;
    case RowKind.warning:
      return (
        <Chip kind={ChipKind.warning}>
          {row.words}
          {row.gap === undefined ? null : <Cut text={row.gap} />}
        </Chip>
      );
  }
};

interface CardFaceProps {
  node: MapNode;
  text: CardText;
  isReviewed: boolean;
}

const CardFace = ({ node, text, isReviewed }: CardFaceProps): JSX.Element => {
  const { part, name, rows } = text;
  const isWarned = WARNING_KINDS.some((kind) => hasFact(node, kind));

  return (
    <span aria-hidden="true" className="card-face">
      {isReviewed ? <ReviewedSign isOnCorner /> : null}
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
          style={{ height: rowHeight(row) }}
        >
          <RowContent row={row} />
        </span>
      ))}
    </span>
  );
};

export interface CardActions {
  /** Goes to the card of a piece that another story shows; absent on a map without tags. */
  onGoTo?: (piece: Piece) => void;
  /** With a circle that closes at the code, to show that in place of the code. */
  onOpen: (code: CodeRef, card: MapSpot, circle?: readonly CodeRef[]) => void;
  onFocus: (spot: MapSpot, element: Element) => void;
}

interface CardProps extends CardActions {
  card: PlacedCard;
  storyNumber: number;
  state: MapState;
  /** Absent while nothing is followed. */
  isOnPath: boolean | undefined;
  /** Whether its code is the one that is open beside the map. */
  isOpened: boolean;
  isReviewed: boolean;
  otherLinks: readonly MapLink[];
}

interface PartProps extends CardProps {
  text: CardText;
}

function factMarkOf({
  card: { node },
  state,
}: Pick<CardProps, 'card' | 'state'>): boolean | undefined {
  const { shownFact } = state;

  return factMark(state, shownFact !== undefined && hasFact(node, shownFact));
}

const CardCircles = ({
  card,
  text,
  state,
  storyNumber,
  isOnPath,
  onOpen,
  onFocus,
}: PartProps): JSX.Element => {
  const { node, x, y, width } = card;
  const { circles } = node.notes;
  const spot = { story: storyNumber, card: node.id };
  const place = circlePlace(text, state.mode);

  if (place === undefined || circles === undefined) {
    return <></>;
  }

  return (
    <CircleButton
      circles={circles}
      lines={text.rows.flatMap((row) => (row.kind === RowKind.warning ? (row.circle ?? []) : []))}
      box={{
        x: x + CARD_SIDE,
        y: y + place.top,
        width: width - 2 * CARD_SIDE,
        height: place.height,
      }}
      picked={state.picked}
      isDimmed={isDimmed(factMarkOf({ card, state }), isOnPath)}
      onOpen={(circle) => {
        onOpen(node.code, spot, circle);
      }}
      onFocus={(button) => {
        onFocus(spot, button);
      }}
    />
  );
};

const CardButton = ({
  card,
  text,
  storyNumber,
  state,
  isOnPath,
  isOpened,
  isReviewed,
  otherLinks,
  onGoTo,
  onOpen,
  onFocus,
}: PartProps): JSX.Element => {
  const { mode, shownFact } = state;
  const { node, x, y, width, height } = card;
  const { kind, code } = node;
  const spot = { story: storyNumber, card: node.id };

  return (
    <button
      type="button"
      id={elementIdOf(spot)}
      className="card"
      style={{ left: x, top: y, width, height }}
      aria-label={cardLabel(node, { mode, shownFact, isReviewed, otherLinks })}
      aria-describedby={isOnPath === true ? ON_PATH_ID : undefined}
      aria-current={isOpened ? true : undefined}
      data-kind={kind}
      data-has-fact={factMarkOf({ card, state })}
      data-is-on-path={isOnPath}
      onClick={() => {
        if (kind === MapNodeKind.tag && code.piece !== undefined) {
          onGoTo?.(code.piece);
        } else {
          onOpen(code, spot);
        }
      }}
      onFocus={({ currentTarget }) => {
        onFocus(spot, currentTarget);
      }}
    >
      <CardFace node={node} text={text} isReviewed={isReviewed} />
    </button>
  );
};

export const Card = (props: CardProps): JSX.Element => {
  const text = cardText(props.card.node, props.state.mode);

  return (
    <>
      <CardButton {...props} text={text} />
      <CardCircles {...props} text={text} />
    </>
  );
};
