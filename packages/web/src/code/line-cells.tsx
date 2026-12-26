import type { Side } from '@diffthread/core/types';
import type { JSX } from 'react';
import { amount } from '../text/amounts.js';
import type { CodeRow } from '../model/code-rows.js';
import {
  SegmentKind,
  endInWords,
  segmentsOf,
  startOfLine,
  type Segment,
  type TextMark,
} from './line-text.js';

/** `line 12`, or `old line 12` where only the old code has it. */
export function lineName({ base, head }: CodeRow): string {
  return head === undefined ? `old line ${String(base)}` : `line ${String(head)}`;
}

const Characters = ({ segment: { kind, text } }: { segment: Segment }): JSX.Element => {
  switch (kind) {
    case SegmentKind.plain:
      return <>{text}</>;
    case SegmentKind.escaped:
      return <span className="escape">{text}</span>;
    case SegmentKind.rightToLeft:
      return <bdi>{text}</bdi>;
  }
};

export interface ShownLine {
  row: CodeRow;
  marks: readonly TextMark[];
  /** False while only the start of a long line is shown. */
  isWhole: boolean;
  onShowWhole: () => void;
}

const Segments = ({ segments }: { segments: readonly Segment[] }): JSX.Element => (
  <span>
    {segments.map((segment, index) =>
      segment.isMarked ? (
        <mark
          key={index}
          data-place={segment.place}
          data-gap={segment.isInGap === true ? true : undefined}
        >
          <Characters segment={segment} />
        </mark>
      ) : (
        <Characters key={index} segment={segment} />
      ),
    )}
  </span>
);

/** As many characters as the narrowest line can have. */
const LONG_WORD = 30;
const BEFORE_LONG_WORD = new RegExp(`^[ \\t]+[^ \\t](?=[^ \\t]{${String(LONG_WORD)}})`, 'u');

/** A browser would leave the first row empty where the first word is longer than a row. */
const PlainText = ({ text }: { text: string }): JSX.Element => {
  const start = BEFORE_LONG_WORD.exec(text)?.[0] ?? '';

  return start === '' ? (
    <>{text}</>
  ) : (
    <>
      <span className="line-start">{start}</span>
      {text.slice(start.length)}
    </>
  );
};

const LineText = ({ line }: { line: ShownLine }): JSX.Element => {
  const { row, marks, isWhole, onShowWhole } = line;
  const text = isWhole ? row.text : startOfLine(row.text, marks);
  const rest = row.text.length - text.length;
  const segments = segmentsOf(text, marks);
  const isPlain = segments.every(({ kind, isMarked }) => kind === SegmentKind.plain && !isMarked);

  return (
    <>
      <bdi dir="ltr">
        {isPlain ? <PlainText text={text} /> : <Segments key={text.length} segments={segments} />}
      </bdi>
      {rest === 0 ? null : (
        <>
          {' '}
          <button type="button" className="text-link" onClick={onShowWhole}>
            Show the other {amount(rest, 'character')} of {lineName(row)}
          </button>
        </>
      )}
      {row.end === undefined ? null : <span className="line-end"> {endInWords(row.end)}</span>}
    </>
  );
};

const ChangeSide = { added: 'added', removed: 'removed' } as const;

type ChangeSide = (typeof ChangeSide)[keyof typeof ChangeSide];

const SIGNS: Readonly<Record<ChangeSide, string>> = {
  [ChangeSide.added]: '+',
  [ChangeSide.removed]: '−',
};

function changeOf({ base, owner }: CodeRow): ChangeSide | undefined {
  if (owner === undefined) {
    return undefined;
  }

  return base === undefined ? ChangeSide.added : ChangeSide.removed;
}

interface LineCellsProps {
  /** Absent for the empty half beside a line that only the other side has. */
  line: ShownLine | undefined;
  /** Whose numbers are shown before the line. */
  sides: readonly Side[];
}

export const LineCells = ({ line, sides }: LineCellsProps): JSX.Element => {
  const change = line && changeOf(line.row);

  return (
    <>
      {sides.map((side) => (
        <td key={side} className="number" data-change={change}>
          {line?.row[side]}
        </td>
      ))}
      <td className="sign" data-change={change}>
        {change === undefined ? null : (
          <>
            <span aria-hidden="true">{SIGNS[change]}</span>
            <span className="visually-hidden">{change}</span>
          </>
        )}
      </td>
      <td className="line-text" data-change={change}>
        {line === undefined ? null : <LineText line={line} />}
      </td>
    </>
  );
};
