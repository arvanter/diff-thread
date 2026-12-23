import { Side } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { withLink, type OpenedPart } from '../../src/code/shown-rows.js';
import {
  Columns,
  TableRowKind,
  tableRows,
  type LineRow,
  type TableRow,
} from '../../src/code/table-rows.js';
import { LimitKind } from '../../src/model/file-limits.js';
import type { LineOwner } from '../../src/model/line-owners.js';
import { SetAsideKind } from '../../src/model/set-aside.js';
import { fileOf, lines, partOf as fullPartOf, run, type MarkedLine } from '../helpers/code-rows.js';
import { gapIn } from '../helpers/gap-mark.js';
import { linkAt, placeAt } from '../helpers/link-places.js';

const own = SetAsideKind.tests;
const a = SetAsideKind.config;
const b = SetAsideKind.generated;

function ownerName(owner: LineOwner): string {
  return typeof owner === 'string' ? owner : 'a piece';
}

function lineInWords({ old, now }: LineRow): string {
  return [old, now].map((index) => String(index ?? '')).join('|');
}

/** One word for each row: the two sides of a line, or what a label says. */
function inWords(row: TableRow): string {
  switch (row.kind) {
    case TableRowKind.line:
      return lineInWords(row);
    case TableRowKind.owner:
      return [`of ${ownerName(row.owner)}`, row.side ?? []].flat().join(', ');
    case TableRowKind.gap:
      return `gap ${row.mark.gap.text}`;
    case TableRowKind.place:
      return `place ${String(row.mark.number)}`;
    case TableRowKind.hidden:
      return `hidden ${String(row.run.first)} to ${String(row.run.last)}`;
    case TableRowKind.missing:
      return `missing ${String(row.lines ?? 'any')}`;
  }
}

function partOf(marked: readonly MarkedLine[], rest: Partial<OpenedPart> = {}): OpenedPart {
  return fullPartOf(marked, { owner: own, ...rest });
}

function shownIn(columns: Columns, part: OpenedPart, shown = part.runs): string[] {
  return tableRows(part, shown, columns).map(inWords);
}

describe('table rows in one column', () => {
  it('has every shown line in order, on the sides that have it', () => {
    const part = partOf([...lines(1), ...lines(2, '-', own), ...lines(1, '+', own), ...lines(1)]);

    expect(shownIn(Columns.one, part)).toEqual(['0|0', '1|', '2|', '|3', '4|4']);
  });

  it('says whose changed lines are where that is someone else, and where it changes back', () => {
    const part = partOf([
      ...lines(1, '+', own),
      ...lines(1, '-', a),
      ...lines(2, '+', a),
      ...lines(1),
      ...lines(1, '+', a),
      ...lines(1, '+', b),
      ...lines(1),
      ...lines(1, '+', own),
    ]);

    expect(shownIn(Columns.one, part)).toEqual([
      '|0',
      `of ${a}`,
      '1|',
      '|2',
      '|3',
      '4|4',
      '|5',
      `of ${b}`,
      '|6',
      '7|7',
      `of ${own}`,
      '|8',
    ]);
  });

  it('says it for every changed line in view of unchanged code', () => {
    const { owner: _, ...part } = partOf([...lines(1, '+', a), ...lines(1)]);

    expect(shownIn(Columns.one, part)).toEqual([`of ${a}`, '|0', '1|1']);
  });

  it('says it again after hidden lines', () => {
    const part = partOf([...lines(1, '+', a), ...lines(5), ...lines(1, '+', a)]);

    expect(shownIn(Columns.one, part, [run(0, 0), run(6, 6)])).toEqual([
      `of ${a}`,
      '|0',
      'hidden 1 to 5',
      `of ${a}`,
      '|6',
    ]);
  });

  it('has each gap under the line it ends in, in the order they come', () => {
    const gaps = [gapIn({ row: 0, text: 'x' }), gapIn({ row: 0, text: 'y' }), gapIn({ row: 2 })];

    expect(shownIn(Columns.one, partOf(lines(3), { gaps }), [run(0, 1)])).toEqual([
      '0|0',
      'gap x',
      'gap y',
      '1|1',
      'hidden 2 to 2',
    ]);
  });

  it('has each place of a link under the line it ends in, above the gaps there', () => {
    const link = linkAt(
      placeAt([1, 0], [1, 2]),
      placeAt([1, 4], [1, 6]),
      placeAt([1, 8], [2, 2]),
      placeAt([3, 0], [3, 2]),
    );
    const [part = partOf([])] = withLink([partOf(lines(3), { gaps: [gapIn({ row: 0 })] })], link);

    expect(shownIn(Columns.one, part, [run(0, 1)])).toEqual([
      '0|0',
      'place 1',
      'place 2',
      'gap x.log(...)',
      '1|1',
      'place 3',
      'hidden 2 to 2',
    ]);
  });
});

describe('table rows in two columns', () => {
  it('puts the removed and the added lines of a change side by side', () => {
    const more = (removed: number, added: number): string[] =>
      shownIn(
        Columns.two,
        partOf([...lines(removed, '-', own), ...lines(added, '+', own), ...lines(1)]),
      );

    expect(more(2, 1)).toEqual(['0|2', '1|', '3|3']);
    expect(more(1, 3)).toEqual(['0|1', '|2', '|3', '4|4']);
    expect(more(0, 1)).toEqual(['|0', '1|1']);
  });

  it('starts again after each unchanged line', () => {
    const change = [...lines(1, '-', own), ...lines(1, '+', own)];

    expect(shownIn(Columns.two, partOf([...change, ...lines(1), ...change]))).toEqual([
      '0|1',
      '2|2',
      '3|4',
    ]);
  });

  it('pairs only lines that are shown', () => {
    const part = partOf([...lines(3, '-', a), ...lines(3, '+', own)]);

    expect(shownIn(Columns.two, part, [run(2, 4)])).toEqual([
      'hidden 0 to 1',
      `of ${a}, base`,
      '2|3',
      '|4',
      'hidden 5 to 5',
    ]);
  });

  it('says once for both sides whose the lines of a change are', () => {
    const part = partOf([
      ...lines(1, '+', a),
      ...lines(1),
      ...lines(1, '-', a),
      ...lines(1, '+', a),
      ...lines(1),
      ...lines(1, '-', own),
    ]);

    expect(shownIn(Columns.two, part)).toEqual([
      `of ${a}`,
      '|0',
      '1|1',
      '2|3',
      '4|4',
      `of ${own}`,
      '5|',
    ]);
  });

  it('says it on each side where one change holds lines of several', () => {
    const part = partOf([
      ...lines(2, '-', a),
      ...lines(1, '-', b),
      ...lines(1, '+', own),
      ...lines(1, '+', a),
      ...lines(1, '+', b),
    ]);

    expect(shownIn(Columns.two, part)).toEqual([
      `of ${a}, base`,
      '0|3',
      `of ${a}, head`,
      '1|4',
      `of ${b}`,
      '2|5',
    ]);
  });

  it('says it for one side when only the other side was told', () => {
    const change = [...lines(1, '-', a), ...lines(1, '+', own)];
    const part = partOf([...change, ...lines(1), ...lines(1, '-', own)]);

    expect(shownIn(Columns.two, part)).toEqual([`of ${a}, base`, '0|1', '2|2', `of ${own}`, '3|']);
  });

  it('has the places of a link under the line of either side', () => {
    const link = linkAt(
      placeAt([1, 0], [1, 2]),
      placeAt([1, 0], [1, 2], { side: Side.base }),
      placeAt([2, 0], [2, 2]),
    );
    const change = [...lines(1, '-', own), ...lines(1, '+', own), ...lines(1)];
    const [part = partOf([])] = withLink([partOf(change)], link);

    expect(shownIn(Columns.two, part)).toEqual(['0|1', 'place 2', 'place 1', '2|2', 'place 3']);
  });

  it('has the gaps of both lines under them, those of the old code first', () => {
    const gaps = [
      gapIn({ row: 0, text: 'old', side: Side.base }),
      gapIn({ row: 1, text: 'new' }),
      gapIn({ row: 2, text: 'same' }),
    ];
    const part = partOf([...lines(1, '-', own), ...lines(1, '+', own), ...lines(1)], { gaps });

    expect(shownIn(Columns.two, part)).toEqual(['0|1', 'gap old', 'gap new', '2|2', 'gap same']);
  });
});

describe('table rows for lines that are not shown', () => {
  const part = partOf([...lines(30), ...lines(4, '+', a), ...lines(30)]);

  it.each(Object.values(Columns))('say which they are and how many changed: %s', (columns) => {
    const [hidden, ...rest] = tableRows(part, [run(34, 63)], columns);

    expect(hidden).toEqual({
      kind: TableRowKind.hidden,
      run: run(0, 33),
      more: { before: run(14, 33), all: run(0, 33) },
      changed: 4,
      missing: 0,
    });
    expect(rest).toHaveLength(30);
  });

  it.each([LimitKind.changedLines, LimitKind.mismatch])(
    'do not say how many changed when that is not known: %s',
    (kind) => {
      const file = { ...part.file, limits: [{ kind }] };
      const [hidden] = tableRows({ ...part, file }, [run(40, 63)], Columns.one);

      expect(hidden).not.toHaveProperty('changed');
    },
  );

  it('are only the rest of the file when nothing of the code is known', () => {
    expect(shownIn(Columns.one, part, [])).toEqual(['hidden 0 to 63']);
  });
});

describe('table rows of a file whose text is not in the package', () => {
  function withSkipped(marked: readonly MarkedLine[], at: number): OpenedPart {
    const part = partOf(marked);
    const rows = part.file.rows.map((row, index) => (index === at ? { ...row, skipped: 7 } : row));

    return { ...part, file: { ...part.file, rows, mayGoOn: true } };
  }

  it('say where lines are missing, and that the file may go on', () => {
    const change = lines(1, '+', own);

    expect(shownIn(Columns.one, withSkipped([...change, ...lines(2)], 1))).toEqual([
      '|0',
      'missing 7',
      '1|1',
      '2|2',
      'missing any',
    ]);
  });

  it('do not pair lines on both sides of missing ones, and say again whose they are', () => {
    const part = withSkipped([...lines(1, '-', a), ...lines(1, '+', a)], 1);

    expect(shownIn(Columns.two, part)).toEqual([
      `of ${a}`,
      '0|',
      'missing 7',
      `of ${a}`,
      '|1',
      'missing any',
    ]);
  });

  it('count the missing lines among the hidden ones', () => {
    const part = withSkipped(lines(20), 10);

    expect(tableRows(part, [run(0, 5)], Columns.one).at(-1)).toMatchObject({ missing: 7 });
    expect(shownIn(Columns.one, part, [run(10, 11)])).toEqual([
      'hidden 0 to 9',
      'missing 7',
      '10|10',
      '11|11',
      'hidden 12 to 19',
    ]);
  });

  it('are none when there is no line at all', () => {
    const file = { ...fileOf(), mayGoOn: true };

    expect(shownIn(Columns.one, { file, runs: [], gaps: [] })).toEqual([]);
  });
});
