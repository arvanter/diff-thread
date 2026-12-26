import type { CodeRow } from '../model/code-rows.js';
import type { CodeSpot } from '../model/code-spots.js';
import { uniqueBy } from '../model/collections.js';
import { LineEnd } from '../model/line-ends.js';
import { HIDDEN, escaped } from '../text/visible.js';

export const SegmentKind = {
  plain: 'plain',
  /** Characters that can't be seen by themselves, written out. */
  escaped: 'escaped',
  /** Text in a script that is read from right to left. */
  rightToLeft: 'right-to-left',
} as const;

export type SegmentKind = (typeof SegmentKind)[keyof typeof SegmentKind];

/** Of the places of the link that is open. */
export const PlaceState = {
  /** The one the reviewer is at. */
  open: 'open',
  other: 'other',
} as const;

export type PlaceState = (typeof PlaceState)[keyof typeof PlaceState];

export interface Segment {
  kind: SegmentKind;
  text: string;
  isMarked: boolean;
  /** Only in a place of the link that is open. */
  place?: PlaceState;
  /** Whether such a place is in a gap as well. */
  isInGap?: boolean;
}

/** From one column up to another, which it doesn't include. */
interface TextRange {
  start: number;
  end: number;
}

export interface TextMark extends TextRange {
  /** Only for a place of the link that is open. */
  place?: PlaceState;
}

export interface MarkedSpot extends CodeSpot, Pick<TextMark, 'place'> {}

interface Part extends TextRange {
  kind: SegmentKind;
}

const LONG_LINE = 2_000;
const LONGEST_START = 20_000;
const BYTE_ORDER_MARK = '\ufeff';

/** A tab shows as one. A space that isn't the ordinary one looks like it, and is another character. */
const HIDDEN_IN_CODE = String.raw`(?:(?!\t)[${HIDDEN}]|[^\P{Zs} ])`;
/** The blocks that Unicode keeps for scripts read from right to left. */
const RIGHT_TO_LEFT = String.raw`(?:(?![${HIDDEN}])[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc\u{10800}-\u{10fff}\u{1e800}-\u{1efff}])`;
const SPECIAL = new RegExp(
  `(?<hidden>${HIDDEN_IN_CODE}+)|${RIGHT_TO_LEFT}+(?: +${RIGHT_TO_LEFT}+)*`,
  'gu',
);

function partsOf(text: string): Part[] {
  const parts: Part[] = [];
  let start = 0;

  for (const found of text.matchAll(SPECIAL)) {
    const end = found.index + found[0].length;
    const kind = found.groups?.hidden === undefined ? SegmentKind.rightToLeft : SegmentKind.escaped;

    parts.push({ kind: SegmentKind.plain, start, end: found.index });
    parts.push({ kind, start: found.index, end });
    start = end;
  }

  return [...parts, { kind: SegmentKind.plain, start, end: text.length }];
}

function cutAt(columns: readonly number[], { kind, start, end }: Part): Part[] {
  const inside = columns.filter((column) => column > start && column < end);

  return [start, ...inside].map((from, index) => ({
    kind,
    start: from,
    end: inside[index] ?? end,
  }));
}

function markedBy(marks: readonly TextMark[]): Omit<Segment, 'kind' | 'text'> {
  const isMarked = marks.length > 0;
  const states = marks.flatMap(({ place }) => place ?? []);
  const [first] = states;

  return first === undefined
    ? { isMarked }
    : {
        isMarked,
        place: states.includes(PlaceState.open) ? PlaceState.open : first,
        isInGap: states.length < marks.length,
      };
}

/** The line in parts that are each drawn in one way, with every character that hides written out. */
export function segmentsOf(text: string, marks: readonly TextMark[] = []): Segment[] {
  const columns = uniqueBy(
    marks.flatMap(({ start, end }) => [start, end]),
    (column) => column,
  ).sort((left, right) => left - right);

  return partsOf(text)
    .flatMap((part) => cutAt(columns, part))
    .filter(({ start, end }) => start < end)
    .map(({ kind, start, end }) => {
      const part = text.slice(start, end);

      return {
        kind,
        text: kind === SegmentKind.escaped ? Array.from(part, escaped).join('') : part,
        ...markedBy(marks.filter((mark) => mark.start <= start && end <= mark.end)),
      };
    });
}

export function marksOn(row: CodeRow, spots: readonly MarkedSpot[]): TextMark[] {
  const { text } = row;
  const lead = /^\s*/u.exec(text)?.[0].length ?? 0;

  return spots.flatMap(({ side, start, end, isExact, place }) => {
    const line = row[side];

    if (!isExact || line === undefined || line < start.line || line > end.line) {
      return [];
    }

    const shift = line === 1 && text.startsWith(BYTE_ORDER_MARK) ? 1 : 0;

    return [
      {
        start: line === start.line ? start.column + shift : lead,
        end: line === end.line ? end.column + shift : text.length,
        ...(place === undefined ? {} : { place }),
      },
    ];
  });
}

export function endInWords({ now, before }: NonNullable<CodeRow['end']>): string {
  if (before === undefined) {
    return 'No line break at its end';
  }

  if (now === LineEnd.none || before === LineEnd.none) {
    return `Only the line break at its end was ${now === LineEnd.none ? 'removed' : 'added'}`;
  }

  return `Only its line ending changed, ${now === LineEnd.windows ? 'to' : 'from'} a Windows one (CRLF)`;
}

/** What is shown of a line at first, up to the place that the reviewer is at when that is further. */
export function startOfLine(text: string, marks: readonly TextMark[] = []): string {
  const ends = marks.filter(({ place }) => place === PlaceState.open).map(({ end }) => end);
  const furthest = Math.max(LONG_LINE, ...ends);
  const start = text.slice(0, furthest > LONGEST_START ? LONG_LINE : furthest);
  const isWhole = start.length === text.length || !/[\ud800-\udbff]$/u.test(start);

  return isWhole ? start : start.slice(0, -1);
}
