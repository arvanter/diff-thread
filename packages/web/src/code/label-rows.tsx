import { Side } from '@diffthread/core/types';
import type { JSX, ReactNode } from 'react';
import { amount, capitalized, numberInWords } from '../text/amounts.js';
import { CodeName } from '../text/code-text.js';
import { usedHere } from '../text/code-words.js';
import type { CodeRow } from '../model/code-rows.js';
import type { LineOwner } from '../model/line-owners.js';
import type { PlaceMark } from '../model/place-marks.js';
import { rowsInRun, type RowRun } from '../model/row-runs.js';
import type { Piece } from '../model/stories.js';
import { SourceText } from '../text/source-text.js';
import { GAP_WORDS, SET_ASIDE_WORDS } from '../text/words.js';
import { lineName } from './line-cells.js';
import type { GapRow, HiddenRow, MissingRow, PlaceRow } from './table-rows.js';

interface OwnerLabelProps {
  owner: LineOwner;
  isOwn: boolean;
  onOpen: ((piece: Piece) => void) | undefined;
}

export const OwnerLabel = ({ owner, isOwn, onOpen }: OwnerLabelProps): JSX.Element => {
  if (typeof owner === 'string') {
    return <>Set aside: {SET_ASIDE_WORDS[owner].title}</>;
  }

  const name = <CodeName symbol={owner.change.symbol} />;

  if (!('storyNumber' in owner)) {
    return <>A change that fits nowhere: {name}</>;
  }

  if (isOwn) {
    return <>Changed in this code</>;
  }

  return (
    <>
      Changed in{' '}
      {onOpen === undefined ? (
        name
      ) : (
        <button
          type="button"
          className="text-link"
          onClick={() => {
            onOpen(owner);
          }}
        >
          {name}
        </button>
      )}
      , story {owner.storyNumber}
    </>
  );
};

const NOT_EXACT = 'It is somewhere in this template: the exact place isn’t known.';

export const GapLabel = ({ row: { mark } }: { row: GapRow }): JSX.Element => {
  const { gap, reason, spot } = mark;
  const { title, meaning } = GAP_WORDS[reason];

  return (
    <>
      <b>{spot.side === Side.base ? 'Gap in the old code' : 'Gap'}</b>:{' '}
      <span className="code-name">
        <SourceText>{gap.text}</SourceText>
      </span>
      . {title}. {meaning}
      {spot.isExact ? null : ` ${NOT_EXACT}`}
    </>
  );
};

function lineInWords({ place: { spot }, isChanged }: PlaceMark): string {
  const isOneLine = spot.start.line === spot.end.line;

  if (isChanged === true) {
    return isOneLine ? 'on a line that changed' : 'on lines of which at least one changed';
  }

  return `on ${isOneLine ? 'a line' : 'lines'} that didn’t change`;
}

/** Which place it is when there are several, and what is known of its line. */
function aboutPlace(mark: PlaceMark, count: number): string {
  const { start, end, isExact } = mark.place.spot;
  const which = count === 1 ? [] : [`Place ${String(mark.number)} of ${String(count)}`];

  if (isExact && mark.isChanged !== undefined) {
    return `${capitalized([...which, lineInWords(mark)].join(', '))}.`;
  }

  const lines = start.line === end.line ? 'this line' : 'these lines';
  const unknown = isExact ? `It isn’t known whether ${lines} changed.` : NOT_EXACT;

  return [...which.map((words) => `${words}.`), unknown].join(' ');
}

export const PlaceLabel = ({ row: { mark, connection } }: { row: PlaceRow }): JSX.Element => (
  <>
    <b>
      {usedHere(mark.place.kinds)}
      {mark.place.spot.side === Side.base ? ' in the old code' : null}
    </b>
    : <CodeName symbol={connection.to.symbol} />. {aboutPlace(mark, connection.places.length)}
  </>
);

export const MissingLabel = ({ row: { lines } }: { row: MissingRow }): JSX.Element => (
  <>
    {lines === undefined
      ? 'The file may go on here: the rest was left out'
      : `${amount(lines, 'line')} ${lines === 1 ? 'was' : 'were'} left out here`}
  </>
);

function changedInWords(changed: number | undefined, count: number): string {
  if (changed === undefined) {
    return '';
  }

  const words = new Map([
    [0, 'none'],
    [count, 'all'],
  ]);

  return `, ${words.get(changed) ?? numberInWords(changed)} of them changed`;
}

interface ShowButtonProps {
  onPress: () => void;
  children: ReactNode;
}

const ShowButton = ({ onPress, children }: ShowButtonProps): JSX.Element => (
  <button type="button" className="text-link" onClick={onPress}>
    <span className="visually-hidden">Show</span> {children}
  </button>
);

interface HiddenLabelProps {
  row: HiddenRow;
  /** All rows of the file. */
  rows: readonly CodeRow[];
  onShow: (rows: RowRun) => void;
}

export const HiddenLabel = ({ row, rows, onShow }: HiddenLabelProps): JSX.Element => {
  const { run, more, changed, missing } = row;
  const { after, before, all } = more;

  const nameOf = (index: number): string => {
    const found = rows[index];

    return found === undefined ? '' : lineName(found);
  };

  const count = rowsInRun(run);
  const leftOut = missing === 0 ? '' : `, and ${numberInWords(missing)} more that were left out`;
  const isAll = rowsInRun(all) === count;

  return (
    <div className="hidden-lines">
      <span>
        {amount(count, 'line')} not shown{changedInWords(changed, count)}
        {leftOut}.
      </span>{' '}
      {after === undefined ? null : (
        <>
          <ShowButton
            onPress={() => {
              onShow(after);
            }}
          >
            {rowsInRun(after)}{' '}
            {run.first === 0 ? 'from the start' : `after ${nameOf(run.first - 1)}`}
          </ShowButton>{' '}
        </>
      )}
      {before === undefined ? null : (
        <>
          <ShowButton
            onPress={() => {
              onShow(before);
            }}
          >
            {rowsInRun(before)} before {nameOf(run.last + 1)}
          </ShowButton>{' '}
        </>
      )}
      <ShowButton
        onPress={() => {
          onShow(all);
        }}
      >
        {isAll ? 'all' : 'the next'} {numberInWords(rowsInRun(all))}
        {isAll ? (
          <span className="visually-hidden">
            , from {nameOf(run.first)} to {nameOf(run.last)}
          </span>
        ) : null}
      </ShowButton>
    </div>
  );
};
