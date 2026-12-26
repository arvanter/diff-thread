import { Side } from '@diffthread/core/types';
import type { JSX } from 'react';
import type { CodeRow } from '../model/code-rows.js';
import type { CodeSpot } from '../model/code-spots.js';
import type { RowRun } from '../model/row-runs.js';
import type { Piece } from '../model/stories.js';
import { SPACE } from '../ui/values.js';
import { SPOT_ID } from './code-place.js';
import { GapLabel, HiddenLabel, MissingLabel, OwnerLabel, PlaceLabel } from './label-rows.js';
import { LineCells, type ShownLine } from './line-cells.js';
import { marksOn, type MarkedSpot } from './line-text.js';
import type { OpenedPart } from './shown-rows.js';
import { Columns, TableRowKind, type LineRow, type OwnerRow, type TableRow } from './table-rows.js';

const SIDES = Object.values(Side);

const SIDE_WORDS: Readonly<Record<Side, string>> = { [Side.base]: 'Old', [Side.head]: 'New' };

export interface TableLook {
  part: OpenedPart;
  columns: Columns;
  /** Those of which the file has lines. */
  sides: readonly Side[];
  /** How many characters its longest line number has. */
  digits: number;
  /** The places to mark in a row of the file. */
  spotsAt: (row: number) => readonly MarkedSpot[];
  /** The gap, the place of a link or the row that the code was opened for. */
  opened?: CodeSpot | number;
  /** The long lines that are shown as a whole. */
  wholeLines: ReadonlySet<CodeRow>;
  onShow: (rows: RowRun) => void;
  onShowWholeLine: (row: number) => void;
  onOpen: ((piece: Piece) => void) | undefined;
}

function cellCount({ columns, sides }: TableLook): number {
  return columns === Columns.two ? 6 : sides.length + 2;
}

const Head = ({ look: { columns, sides } }: { look: TableLook }): JSX.Element => {
  const names =
    columns === Columns.two
      ? SIDES.flatMap((side) => [`${SIDE_WORDS[side]} line`, 'Change', `${SIDE_WORDS[side]} code`])
      : [...sides.map((side) => `${SIDE_WORDS[side]} line`), 'Change', 'Code'];

  return (
    <thead>
      <tr>
        {names.map((name, index) => (
          <th key={index} scope="col">
            <span className="visually-hidden">{name}</span>
          </th>
        ))}
      </tr>
    </thead>
  );
};

/** The same in every table of a file, so that their columns line up. */
const Widths = ({ look: { columns, sides, digits } }: { look: TableLook }): JSX.Element => {
  const number = { width: `calc(${String(digits)}ch + ${String(2 * SPACE.near)}px)` };
  const halves = columns === Columns.two ? SIDES.map((side) => [side]) : [sides];

  return (
    <colgroup>
      {halves.flatMap((half, index) => [
        ...half.map((side) => <col key={side} style={number} />),
        <col key={`sign ${String(index)}`} className="sign-column" />,
        <col key={`text ${String(index)}`} />,
      ])}
    </colgroup>
  );
};

function shownLine(index: number, look: TableLook, side?: Side): ShownLine | undefined {
  const { part, spotsAt, wholeLines, onShowWholeLine } = look;
  const row = part.file.rows[index];

  return (
    row && {
      row,
      marks: marksOn(
        row,
        spotsAt(index).filter((spot) => side === undefined || spot.side === side),
      ),
      isWhole: wholeLines.has(row),
      onShowWhole: () => {
        onShowWholeLine(index);
      },
    }
  );
}

const LineOfCode = ({ row, look }: { row: LineRow; look: TableLook }): JSX.Element => {
  const { old, now } = row;
  const { columns, sides, opened } = look;
  const isOpened = opened !== undefined && (opened === old || opened === now);

  return (
    <tr
      data-old={old}
      data-now={now}
      {...(isOpened ? { id: SPOT_ID, className: 'opened-line' } : {})}
    >
      {columns === Columns.two ? (
        [
          { side: Side.base, index: old },
          { side: Side.head, index: now },
        ].map(({ side, index }) => (
          <LineCells
            key={side}
            line={index === undefined ? undefined : shownLine(index, look, side)}
            sides={[side]}
          />
        ))
      ) : (
        <LineCells line={shownLine(now ?? old ?? 0, look)} sides={sides} />
      )}
    </tr>
  );
};

const OwnerCells = ({
  row: { owner, side },
  look,
}: {
  row: OwnerRow;
  look: TableLook;
}): JSX.Element => {
  const label = <OwnerLabel owner={owner} isOwn={owner === look.part.owner} onOpen={look.onOpen} />;

  return side === undefined ? (
    <td colSpan={cellCount(look)}>{label}</td>
  ) : (
    <>
      {SIDES.map((other) => (
        <td key={other} colSpan={cellCount(look) / SIDES.length}>
          {other === side ? label : null}
        </td>
      ))}
    </>
  );
};

function spotOf(row: TableRow): CodeSpot | undefined {
  switch (row.kind) {
    case TableRowKind.gap:
      return row.mark.spot;
    case TableRowKind.place:
      return row.mark.place.spot;
    default:
      return undefined;
  }
}

type LabelRow = Exclude<TableRow, LineRow | OwnerRow>;

const Label = ({ row, look }: { row: LabelRow; look: TableLook }): JSX.Element => {
  switch (row.kind) {
    case TableRowKind.gap:
      return <GapLabel row={row} />;
    case TableRowKind.place:
      return <PlaceLabel row={row} />;
    case TableRowKind.hidden:
      return <HiddenLabel row={row} rows={look.part.file.rows} onShow={look.onShow} />;
    case TableRowKind.missing:
      return <MissingLabel row={row} />;
  }
};

const LabelOfLines = ({
  row,
  look,
}: {
  row: Exclude<TableRow, LineRow>;
  look: TableLook;
}): JSX.Element => {
  const spot = spotOf(row);
  const isOpened = spot !== undefined && spot === look.opened;

  return (
    <tr className={`label-row ${row.kind}-row`} {...(isOpened ? { id: SPOT_ID } : {})}>
      {row.kind === TableRowKind.owner ? (
        <OwnerCells row={row} look={look} />
      ) : (
        <td colSpan={cellCount(look)}>
          <Label row={row} look={look} />
        </td>
      )}
    </tr>
  );
};

export interface KeyedRow {
  /** The same for as long as the row is there, whatever is shown above it. */
  key: string;
  row: TableRow;
}

export interface CodeTableProps {
  name: string;
  rows: readonly KeyedRow[];
  look: TableLook;
}

export const CodeTable = ({ name, rows, look }: CodeTableProps): JSX.Element => (
  <table className="code-table" aria-label={name}>
    <Widths look={look} />
    <Head look={look} />
    <tbody>
      {rows.map(({ key, row }) =>
        row.kind === TableRowKind.line ? (
          <LineOfCode key={key} row={row} look={look} />
        ) : (
          <LabelOfLines key={key} row={row} look={look} />
        ),
      )}
    </tbody>
  </table>
);
