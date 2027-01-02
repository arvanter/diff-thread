import { Side } from '@diffthread/core/types';
import { useMemo, useRef, type JSX, type ReactNode } from 'react';
import { numberInWords } from '../text/amounts.js';
import type { CodeFile } from '../model/code-files.js';
import type { CodeRow } from '../model/code-rows.js';
import { isInFile, type CodeSpot } from '../model/code-spots.js';
import { lookupBy } from '../model/collections.js';
import { isInRun, rowsInRuns, type RowRun } from '../model/row-runs.js';
import type { Piece } from '../model/stories.js';
import { SourceText } from '../text/source-text.js';
import { Tool } from '../ui/tool.js';
import { TEXT } from '../ui/values.js';
import { visible } from '../text/visible.js';
import { CodeTable, type CodeTableProps, type KeyedRow, type TableLook } from './code-table.js';
import { useFocusOnRow } from './focus-on-row.js';
import { limitWords } from './limit-words.js';
import { PlaceState, type MarkedSpot } from './line-text.js';
import { firstRows, hiddenRuns, showRows, wholeFile, type OpenedPart } from './shown-rows.js';
import { Columns, TableRowKind, tableRows, type TableRow } from './table-rows.js';
import styles from './file-view.module.css';

const ROWS_PER_TABLE = 500;
const LINE_HEIGHT = TEXT.label.line;

/** The sides of which a file has lines. */
function sidesOf({ rows }: CodeFile): Side[] {
  return Object.values(Side).filter((side) => rows.some((row) => row[side] !== undefined));
}

/** Not when all lines are the same on both sides, or only one side has any. */
export function canBeSideBySide(file: CodeFile): boolean {
  const isChanged = file.rows.some(({ base, head }) => base === undefined || head === undefined);

  return isChanged && sidesOf(file).length > 1;
}

/** Not for a set-aside file, or one without a line, where the limits say why. */
function aboutCode({ file: { rows }, runs, owner, declared }: OpenedPart): string {
  if (runs.length > 0 || rows.length === 0 || typeof owner === 'string') {
    return '';
  }

  return declared === undefined
    ? 'The analysis doesn’t know which lines of this file belong to this code.'
    : 'The lines of this code are not here.';
}

function isWholeIn({ rows, mayGoOn }: CodeFile): boolean {
  return !mayGoOn && rows.every(({ skipped }) => skipped === undefined);
}

/** A run of hidden rows only gets smaller, so it goes by the one it was at first. */
function keyedRows(rows: readonly TableRow[], hiddenAtFirst: readonly RowRun[]): KeyedRow[] {
  let line = '';
  let labels = 0;

  return rows.map((row) => {
    if (row.kind === TableRowKind.line) {
      line = `${String(row.old)} ${String(row.now)}`;
      labels = 0;

      return { key: line, row };
    }

    if (row.kind === TableRowKind.hidden) {
      const { first } = row.run;
      const whole = hiddenAtFirst.find((run) => isInRun(first, run));

      return { key: `hidden ${String(whole?.first)}`, row };
    }

    labels += 1;

    return { key: `${line} label ${String(labels)}`, row };
  });
}

function spotsByRow(
  { rowAt }: CodeFile,
  spots: readonly MarkedSpot[],
): (row: number | undefined) => MarkedSpot[] {
  const placed = spots.flatMap((spot) =>
    Array.from({ length: spot.end.line - spot.start.line + 1 }, (_, index) => ({
      spot,
      row: rowAt(spot.side, spot.start.line + index),
    })),
  );
  const at = lookupBy(placed, ({ row }) => row);

  return (row) => at(row).map(({ spot }) => spot);
}

function openedIn(
  { file, gaps, link }: OpenedPart,
  spot: CodeSpot | undefined,
): CodeSpot | number | undefined {
  if (spot === undefined || !isInFile(spot, file)) {
    return undefined;
  }

  const labelled = [...gaps, ...(link?.marks ?? []).map(({ place }) => place)];

  return labelled.some((mark) => mark.spot === spot)
    ? spot
    : file.rowAt(spot.side, spot.start.line);
}

/** The gaps, each place of the link that is open, and any other place the code was opened for. */
function markedSpots({ file, gaps, link }: OpenedPart, opened?: CodeSpot): MarkedSpot[] {
  const places = (link?.marks ?? []).map(({ place: { spot } }) => spot);
  const isOther = opened !== undefined && isInFile(opened, file) && !places.includes(opened);

  return [
    ...gaps.map(({ spot }) => spot),
    ...(isOther ? [opened] : []),
    ...places.map((spot) => ({
      ...spot,
      place: spot === opened ? PlaceState.open : PlaceState.other,
    })),
  ];
}

interface WholeFileButtonProps {
  file: CodeFile;
  /** When there are several files. */
  isNamed: boolean;
  shown: readonly RowRun[];
  atFirst: readonly RowRun[];
  onShow: (rows: readonly RowRun[]) => void;
  onReset: () => void;
}

const WholeFileButton = (props: WholeFileButtonProps): JSX.Element | null => {
  const { file, isNamed, shown, atFirst, onShow, onReset } = props;
  const rowCount = file.rows.length;

  if (rowsInRuns(atFirst) === rowCount) {
    return null;
  }

  const left = rowCount - rowsInRuns(shown);
  const next = wholeFile(shown, rowCount);
  const added = rowsInRuns(next) - rowsInRuns(shown);
  const all = isWholeIn(file) ? 'Whole file' : 'Show all lines that are here';

  return (
    <Tool
      onPress={() => {
        if (left === 0) {
          onReset();
        } else {
          onShow(next);
        }
      }}
    >
      {left === 0 ? 'Only this code' : null}
      {left > 0 && added === left ? all : null}
      {added < left ? `Show ${numberInWords(added)} more lines of the file` : null}
      {isNamed ? <span className="visually-hidden">, {visible(file.filePath)}</span> : null}
    </Tool>
  );
};

/** As high as its lines are when none of them wraps, until the browser has drawn it. */
const TablePart = ({ rows, ...props }: CodeTableProps): JSX.Element => (
  <div
    className="part-of-code"
    style={{ containIntrinsicHeight: `auto ${String(rows.length * LINE_HEIGHT)}px` }}
  >
    <CodeTable rows={rows} {...props} />
  </div>
);

interface TablesProps extends Omit<CodeTableProps, 'name'> {
  path: string;
}

/** Long code is in several tables, so that the browser can leave out the ones that are out of sight. */
const Tables = ({ path, rows, look }: TablesProps): JSX.Element => {
  const name = `Code of ${visible(path)}`;
  const count = Math.ceil(rows.length / ROWS_PER_TABLE);

  if (count === 1) {
    return <CodeTable name={name} rows={rows} look={look} />;
  }

  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <TablePart
          key={index}
          name={`${name}, part ${String(index + 1)} of ${String(count)}`}
          rows={rows.slice(index * ROWS_PER_TABLE, (index + 1) * ROWS_PER_TABLE)}
          look={look}
        />
      ))}
    </>
  );
};

export interface FileViewProps {
  part: OpenedPart;
  columns: Columns;
  /** Whether its path has to be given. */
  isNamed: boolean;
  /** Absent as long as the reviewer opened nothing more. */
  shown: readonly RowRun[] | undefined;
  onShow: (file: CodeFile, rows: readonly RowRun[]) => void;
  /** Shows of the file again what it did at first. */
  onReset: (file: CodeFile) => void;
  /** The long lines that are shown as a whole. */
  wholeLines: ReadonlySet<CodeRow>;
  onShowWholeLine: (line: CodeRow) => void;
  /** Opens a piece whose lines are in view; without it, the piece is only named. */
  onOpen?: (piece: Piece) => void;
  /** The place it was opened for, which is always shown. */
  spot?: CodeSpot;
  /** More buttons, in the row above its lines. */
  tools?: ReactNode;
}

function useLook(
  { part, columns, spot, wholeLines, onShowWholeLine, onOpen }: FileViewProps,
  onShow: TableLook['onShow'],
  onRow: (row: number) => void,
): TableLook {
  const { file } = part;
  const opened = openedIn(part, spot);
  const { canBeInTwo, ...known } = useMemo(() => {
    const largest = file.rows.reduce(
      (most, { base = 0, head = 0 }) => Math.max(most, base, head),
      0,
    );

    return {
      sides: sidesOf(file),
      canBeInTwo: canBeSideBySide(file),
      digits: String(largest).length,
      spotsAt: spotsByRow(file, markedSpots(part, spot)),
    };
  }, [part, spot]);

  return {
    ...known,
    part,
    columns: canBeInTwo ? columns : Columns.one,
    ...(opened === undefined ? {} : { opened }),
    wholeLines,
    onShow,
    onShowWholeLine: (index) => {
      const line = file.rows[index];

      if (line !== undefined) {
        onRow(index);
        onShowWholeLine(line);
      }
    },
    onOpen,
  };
}

export const FileView = (props: FileViewProps): JSX.Element => {
  const { part, isNamed, shown: more, onShow, onReset, spot, tools } = props;
  const { file } = part;
  const rowCount = file.rows.length;
  const box = useRef<HTMLElement>(null);
  const focusOnRow = useFocusOnRow(box);
  const atFirst = useMemo(() => firstRows(part, spot), [part, spot]);
  const shown = more ?? atFirst;
  const look = useLook(
    props,
    (rows) => {
      focusOnRow(rows.first);
      onShow(file, showRows(shown, [rows], rowCount));
    },
    focusOnRow,
  );
  const { columns } = look;
  const rows = useMemo(
    () => keyedRows(tableRows(part, shown, columns), hiddenRuns(atFirst, rowCount)),
    [part, shown, columns, atFirst, rowCount],
  );
  const limits = useMemo(() => limitWords(file), [file]);
  const unknown = aboutCode(part);

  return (
    <section ref={box} className="file-view">
      {isNamed ? (
        <h3>
          <SourceText>{file.filePath}</SourceText>
        </h3>
      ) : null}
      {file.oldFilePath === undefined ? null : (
        <p className="note">
          This file was <SourceText>{file.oldFilePath}</SourceText> before the change.
        </p>
      )}
      {limits === '' ? null : (
        <p role="note" className="note">
          {limits}
        </p>
      )}
      {unknown === '' ? null : <p className="note">{unknown}</p>}
      <div className={styles.tools}>
        <WholeFileButton
          file={file}
          isNamed={isNamed}
          shown={shown}
          atFirst={atFirst}
          onShow={(next) => {
            onShow(file, next);
          }}
          onReset={() => {
            onReset(file);
          }}
        />
        {tools}
      </div>
      <Tables path={file.filePath} rows={rows} look={look} />
    </section>
  );
};
