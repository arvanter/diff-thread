import { EdgeKind, LeftOutReason, Side } from '@diffthread/core/types';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withLink, type OpenedPart } from '../../src/code/shown-rows.js';
import { Columns } from '../../src/code/table-rows.js';
import type { CodeSpot } from '../../src/model/code-spots.js';
import { LimitKind, type FileLimit } from '../../src/model/file-limits.js';
import { LineEnd } from '../../src/model/line-ends.js';
import { reviewOf } from '../../src/model/review.js';
import { SetAsideKind } from '../../src/model/set-aside.js';
import type { Piece } from '../../src/model/stories.js';
import { line, lines, partOf } from '../helpers/code-rows.js';
import { gapIn } from '../helpers/gap-mark.js';
import { linkAt, placeAt } from '../helpers/link-places.js';
import { textOf } from '../helpers/page-text.js';
import { hunkOf, modified, packageOf, story, symbolAt } from '../helpers/review-package.js';
import { cells, heads, showCode } from '../helpers/shown-code.js';

const own = SetAsideKind.tests;

function pieceNamed(name: string): Piece {
  const change = modified(symbolAt('src/pay.ts', name), hunkOf('src/pay.ts', 1, 0));
  const [first] = reviewOf(packageOf({ stories: [story(change)] })).stories;

  if (first === undefined) {
    throw new Error('no story');
  }

  return first.first;
}

/** The line numbers of a row. */
function numbersOf(row: Element | null): string[] {
  return [...(row?.querySelectorAll('.number') ?? [])].map(textOf);
}

function press(name: string): void {
  fireEvent.click(screen.getByRole('button', { name }));
}

function pressTheFocused(name: string): void {
  screen.getByRole('button', { name }).focus();
  press(name);
}

afterEach(() => {
  cleanup();
});

describe('code in one column', () => {
  it('has the line number on each side, a sign that is said in words too, and the text', () => {
    showCode([
      partOf([line(' ', 'a'), line('-', 'b', own), line('+', 'c', own), line(' ', 'd')], {
        owner: own,
      }),
    ]);

    expect(heads()).toEqual(['Old line', 'New line', 'Change', 'Code']);
    expect(cells()).toEqual([
      ['1', '1', '', 'a'],
      ['2', '', '−removed', 'b'],
      ['', '2', '+added', 'c'],
      ['3', '3', '', 'd'],
    ]);
    expect(screen.getAllByRole('cell', { name: /^(added|removed)$/ })).toHaveLength(2);
    expect(screen.queryByRole('note')).toBeNull();
  });

  const oneSided = [
    { marker: '+', head: 'New line', sign: '+added' },
    { marker: '-', head: 'Old line', sign: '−removed' },
  ] as const;

  it.each(oneSided)(
    'has no numbers for a side the file does not have: $head',
    ({ marker, head, sign }) => {
      showCode([partOf([line(marker, 'a', own)], { owner: own })]);

      expect(heads()).toEqual([head, 'Change', 'Code']);
      expect(cells()).toEqual([['1', sign, 'a']]);
    },
  );

  it('has no sign for a line of which it isn’t known whether it changed, and says why', () => {
    const part = partOf([line(' ', 'a'), line('+', 'b')]);

    showCode([{ ...part, file: { ...part.file, limits: [{ kind: LimitKind.changedLines }] } }]);

    expect(cells()).toEqual([
      ['1', '1', '', 'a'],
      ['', '2', '', 'b'],
    ]);
    expect(screen.getByText(/^Which lines changed isn’t known/)).toBeDefined();
  });
});

describe('code side by side', () => {
  const change = [line('-', 'b', own), line('+', 'c', own), line('+', 'd', own)];

  it('has the old code beside the new code', () => {
    showCode([partOf([line(' ', 'a'), ...change], { owner: own })], { columns: Columns.two });

    expect(heads()).toEqual(['Old line', 'Change', 'Old code', 'New line', 'Change', 'New code']);
    expect(cells()).toEqual([
      ['1', '', 'a', '1', '', 'a'],
      ['2', '−removed', 'b', '2', '+added', 'c'],
      ['', '', '', '3', '+added', 'd'],
    ]);
  });

  it('has room for its line numbers, in as many columns as it has heads', () => {
    const marked = [...lines(99), ...change];

    for (const columns of [Columns.one, Columns.two]) {
      const container = showCode([partOf(marked, { owner: own })], { columns });
      const widths = [...container.querySelectorAll('col')].map((column) => column.style.width);

      expect(widths).toHaveLength(heads().length);
      expect(widths.filter((width) => width === 'calc(3ch + 16px)')).toHaveLength(2);
      cleanup();
    }
  });

  it('is what the reviewer picks, and is not there for a file with only one side', () => {
    showCode([partOf([line(' ', 'a'), ...change], { owner: own })]);

    expect(screen.getByRole('button', { name: 'One column', pressed: true })).toBeDefined();
    press('Side by side');
    expect(screen.getByRole('button', { name: 'Side by side', pressed: true })).toBeDefined();
    expect(heads()).toHaveLength(6);

    cleanup();
    showCode([partOf([line('+', 'a', own)], { owner: own })], { columns: Columns.two });

    expect(heads()).toEqual(['New line', 'Change', 'Code']);
    expect(screen.queryByRole('button', { name: 'Side by side' })).toBeNull();
  });

  it('can be picked when one of its files has two sides', () => {
    showCode([partOf([line('+', 'a', own)], { owner: own }), partOf(change, { owner: own })]);

    expect(screen.getByRole('button', { name: 'Side by side' })).toBeDefined();
  });
});

describe('a changed line of something else', () => {
  it('says which piece it belongs to, and opens that', () => {
    const [pay, send] = [pieceNamed('pay'), pieceNamed('Mail.send')];
    const onOpen = vi.fn();

    showCode([partOf([line('+', 'a', send), line('+', 'b', pay)], { owner: pay })], { onOpen });

    expect(cells().map((row) => row.at(-1))).toEqual([
      'Changed in Mail.send, story 1',
      'a',
      'Changed in this code',
      'b',
    ]);
    press('Mail.send');
    expect(onOpen.mock.calls).toEqual([[send]]);
  });

  it('only names the piece where it can’t be opened', () => {
    showCode([partOf([line('+', 'a', pieceNamed('send'))], { owner: own })]);

    expect(cells()[0]).toEqual(['Changed in send, story 1']);
    expect(screen.queryByRole('button', { name: 'send' })).toBeNull();
  });

  it('says why it is in no story', () => {
    const { unplaced } = reviewOf(
      packageOf({ unclassifiedChanges: [modified(symbolAt('src/pay.ts', 'lost'))] }),
    );
    const marked = [
      line('+', 'a', SetAsideKind.formattingOnly),
      ...unplaced.map((owner) => line('+', 'b', owner)),
    ];

    showCode([partOf(marked)]);

    expect(cells().map((row) => row.at(-1))).toEqual([
      'Set aside: Formatting only',
      'a',
      'A change that fits nowhere: lost',
      'b',
    ]);
  });

  it('is told on its own side only, where the two sides of a change differ', () => {
    const marked = [line('-', 'a', SetAsideKind.config), line('+', 'b', own)];

    showCode([partOf(marked, { owner: own })], { columns: Columns.two });

    expect(cells()).toEqual([
      ['Set aside: Configuration', ''],
      ['1', '−removed', 'a', '1', '+added', 'b'],
    ]);
  });
});

describe('a gap in the code', () => {
  const start = { line: 1, column: 4 };

  it('is marked in its line, and labeled below it with what couldn’t be followed and why', () => {
    const mark = gapIn({ row: 0, text: 'log.write(...)' });
    const spot = { ...mark.spot, start, end: { line: 1, column: 7 } };
    const container = showCode([
      partOf([line(' ', 'pay(log)'), line(' ', 'b')], { gaps: [{ ...mark, spot }] }),
    ]);

    expect(cells().map((row) => row.at(-1))).toEqual([
      'pay(log)',
      'Gap: log.write(...). Through an interface. The interface says what there is, not which code is behind it.',
      'b',
    ]);
    expect([...container.querySelectorAll('mark')].map(textOf)).toEqual(['log']);
  });

  it('is marked in every line it covers', () => {
    const mark = gapIn({ row: 2 });
    const spot = { ...mark.spot, start, end: { line: 3, column: 3 } };
    const marked = ['pay(log', '  .a', '  .b()'].map((text) => line(' ', text));
    const container = showCode([partOf(marked, { gaps: [{ ...mark, spot }] })]);

    expect([...container.querySelectorAll('mark')].map(textOf)).toEqual(['log', '.a', '.']);
    expect(cells()[3]?.[0]).toMatch(/^Gap: /);
  });

  it('is marked on its own side only, with a label under both', () => {
    const mark = gapIn({ row: 0 });
    const spot = { ...mark.spot, start, end: { line: 1, column: 7 } };
    const marked = [line(' ', 'pay(log)'), line('+', 'pay()', own)];
    const container = showCode([partOf(marked, { gaps: [{ ...mark, spot }] })], {
      columns: Columns.two,
    });

    expect([...container.querySelectorAll('td:nth-child(6) mark')].map(textOf)).toEqual(['log']);
    expect(container.querySelectorAll('mark')).toHaveLength(1);
    expect(screen.getByRole<HTMLTableCellElement>('cell', { name: /^Gap: / }).colSpan).toBe(6);
  });

  it('says when its exact place in a template isn’t known, and marks nothing', () => {
    const mark = gapIn({ row: 0 });
    const container = showCode([
      partOf([line(' ', '<p>')], { gaps: [{ ...mark, spot: { ...mark.spot, isExact: false } }] }),
    ]);

    expect(cells()[1]?.[0]).toMatch(
      /It is somewhere in this template: the exact place isn’t known\.$/,
    );
    expect(container.querySelectorAll('mark')).toHaveLength(0);
  });

  it('is on the old side when only the old code had it', () => {
    const mark = gapIn({ row: 0, side: Side.base });
    const spot = { ...mark.spot, start, end: { line: 1, column: 7 } };
    const marked = [line('-', 'pay(log)', own), line('+', 'pay(out)', own)];
    const container = showCode([partOf(marked, { owner: own, gaps: [{ ...mark, spot }] })], {
      columns: Columns.two,
    });

    expect([...container.querySelectorAll('mark')].map(textOf)).toEqual(['log']);
    expect(cells()[1]?.[0]).toMatch(/^Gap in the old code: /);
  });

  it('is in view when the code was opened for it, however long that code is', () => {
    const spot = {
      ...gapIn({ row: 0 }).spot,
      start: { line: 1500, column: 0 },
      end: { line: 1501, column: 1 },
    };

    showCode([partOf(lines(3000))], { spot });

    const numbers = cells().flatMap((row) => (row.length === 4 ? [Number(row[0])] : []));

    expect(numbers).toEqual([
      ...Array.from({ length: 80 }, (_, index) => index + 1),
      ...Array.from({ length: 12 }, (_, index) => index + 1495),
    ]);
  });
});

describe('the places of a link', () => {
  const marksIn = (container: HTMLElement): [string, string | undefined][] =>
    [...container.querySelectorAll('mark')].map((mark) => [textOf(mark), mark.dataset.place]);

  const labels = (): string[] =>
    [...document.querySelectorAll('.place-row')].map((label) => textOf(label));

  const change = [
    line(' ', 'pay(send, send)'),
    line('-', 'send(1)', own),
    line('+', 'send(2)', own),
    line(' ', 'send('),
    line(' ', ')'),
  ];

  const [first, second, changed, long] = [
    placeAt([1, 4], [1, 8], { kinds: [EdgeKind.reference] }),
    placeAt([1, 10], [1, 14], { kinds: [EdgeKind.reference, EdgeKind.typeUsage] }),
    placeAt([2, 0], [2, 4]),
    placeAt([3, 0], [4, 1]),
  ];

  it('are marked in their lines, the one that is open unlike the others', () => {
    const parts = withLink([partOf(change, { owner: own })], linkAt(first, second, changed, long));
    const container = showCode(parts, { spot: second.spot });

    expect(marksIn(container)).toEqual([
      ['send', 'other'],
      ['send', 'open'],
      ['send', 'other'],
      ['send(', 'other'],
      [')', 'other'],
    ]);
  });

  it('have a label each: which one it is, how it is used, and whether its line changed', () => {
    showCode(withLink([partOf(change, { owner: own })], linkAt(first, second, changed, long)));

    expect(labels()).toEqual([
      'Referenced here: send. Place 1 of 4, on a line that didn’t change.',
      'Referenced and referenced as a type here: send. Place 2 of 4, on a line that didn’t change.',
      'Called here: send. Place 3 of 4, on a line that changed.',
      'Called here: send. Place 4 of 4, on lines that didn’t change.',
    ]);
  });

  it('say of a place over several lines that at least one of them changed', () => {
    showCode(withLink([partOf(change, { owner: own })], linkAt(placeAt([2, 0], [3, 4]))));

    expect(labels()).toEqual(['Called here: send. On lines of which at least one changed.']);
  });

  it('are marked as the open one where that lies in another', () => {
    const [outer, inner] = [placeAt([1, 0], [1, 15]), placeAt([1, 4], [1, 8])];
    const container = showCode(withLink([partOf(change, { owner: own })], linkAt(outer, inner)), {
      spot: inner.spot,
    });

    expect(marksIn(container)).toEqual([
      ['pay(', 'other'],
      ['send', 'open'],
      [', send)', 'other'],
    ]);
  });

  it('are not counted when there is only one', () => {
    showCode(withLink([partOf(change, { owner: own })], linkAt(changed)));

    expect(labels()).toEqual(['Called here: send. On a line that changed.']);
  });

  it('say so when they are in the old code', () => {
    const place = placeAt([2, 0], [2, 4], { side: Side.base });
    const container = showCode(withLink([partOf(change, { owner: own })], linkAt(place)), {
      columns: Columns.two,
    });

    expect(labels()).toEqual(['Called here in the old code: send. On a line that changed.']);
    expect([...container.querySelectorAll('td:nth-child(3) mark')].map(textOf)).toEqual(['send']);
    expect(container.querySelectorAll('mark')).toHaveLength(1);
  });

  it('say so when only their template is known, and mark nothing', () => {
    const place = placeAt([1, 0], [4, 1], { isExact: false });
    const container = showCode(withLink([partOf(change, { owner: own })], linkAt(place)));

    expect(labels()).toEqual([
      'Called here: send. It is somewhere in this template: the exact place isn’t known.',
    ]);
    expect(container.querySelectorAll('mark')).toHaveLength(0);
  });

  it('say so when it isn’t known whether their line changed', () => {
    const part = partOf([line(' ', 'send()')]);
    const limited = { ...part.file, limits: [{ kind: LimitKind.changedLines }] };

    showCode(withLink([{ ...part, file: limited }], linkAt(placeAt([1, 0], [1, 4]))));

    expect(labels()).toEqual(['Called here: send. It isn’t known whether this line changed.']);

    const both = partOf([line(' ', 'send('), line(' ', ')')]);

    cleanup();
    showCode(
      withLink(
        [{ ...both, file: { ...both.file, limits: limited.limits } }],
        linkAt(placeAt([1, 0], [2, 1])),
      ),
    );

    expect(labels()).toEqual(['Called here: send. It isn’t known whether these lines changed.']);
  });

  it('are the place the code was opened for by their label', () => {
    showCode(withLink([partOf(change, { owner: own })], linkAt(first, second)), {
      spot: second.spot,
    });

    expect(document.getElementById('opened-spot')?.textContent).toMatch(/Place 2 of 2/);
    expect(document.querySelectorAll('.opened-line')).toHaveLength(0);
  });

  it('are told apart from a gap, also where both are the same characters', () => {
    const gap = { ...gapIn({ row: 0 }), spot: first.spot };
    const parts = withLink([partOf(change, { owner: own, gaps: [gap] })], linkAt(first));
    const container = showCode(parts);

    expect(
      [...container.querySelectorAll('mark')].map(({ dataset }) => [dataset.place, dataset.gap]),
    ).toEqual([['other', 'true']]);
    expect(cells()[1]?.[0]).toMatch(/^Referenced here: /);
    expect(cells()[2]?.[0]).toMatch(/^Gap: /);
  });

  it('are all in view in long code, from the start', () => {
    const link = linkAt(placeAt([500, 0], [500, 1]), placeAt([2500, 0], [2500, 1]));

    showCode(withLink([partOf(lines(3000))], link));

    expect(labels()).toHaveLength(2);
  });
});

describe('the place the code was opened for', () => {
  const start = { line: 2, column: 2 };
  const use = { ...gapIn({ row: 0 }).spot, start, end: { line: 2, column: 5 } };
  const marked = ['a', '  pay()', 'c'].map((text) => line(' ', text));

  function opened(): Element | null {
    return document.getElementById('opened-spot');
  }

  it('is the label of a gap', () => {
    const mark = { ...gapIn({ row: 1 }), spot: use };

    showCode([partOf(marked, { gaps: [{ ...mark, spot: { ...use } }, mark] })], { spot: use });

    expect(opened()?.previousElementSibling?.textContent).toMatch(/^Gap: /);
    expect(opened()?.nextElementSibling?.textContent).toBe('33c');
  });

  it('is the line of a use, which is marked in it', () => {
    const container = showCode([partOf(marked)], { spot: use });

    expect(numbersOf(opened())).toEqual(['2', '2']);
    expect([...container.querySelectorAll('mark')].map(textOf)).toEqual(['pay']);
  });

  it('is only the line when nothing is written there', () => {
    const container = showCode([partOf(marked)], { spot: { ...use, end: start } });

    expect(numbersOf(opened())).toEqual(['2', '2']);
    expect(container.querySelectorAll('mark')).toHaveLength(0);
  });

  it('is found by its side and the path of the file on that side', () => {
    const pay = '  pay()';
    const change = [...(['+', '+', '-', '-'] as const)].map((marker) => line(marker, pay, own));
    const part = partOf(change, { owner: own });
    const renamed = { ...part, file: { ...part.file, oldFilePath: 'src/old.ts' } };
    const [inNew, inOld] = [use, { ...use, side: Side.base }];

    const numbersFor = (spot: CodeSpot): string[] => {
      cleanup();
      showCode([renamed], { spot });

      return numbersOf(opened());
    };

    expect(numbersFor(inNew)).toEqual(['', '2']);
    expect(numbersFor({ ...inOld, filePath: 'src/old.ts' })).toEqual(['2', '']);
    expect(numbersFor(inOld)).toEqual([]);
    expect(numbersFor({ ...inNew, filePath: 'src/old.ts' })).toEqual([]);
    expect(document.querySelectorAll('mark')).toHaveLength(0);
  });
});

describe('lines that are not shown', () => {
  const long = [...lines(60), ...lines(1, '+', own), ...lines(60)];

  function hiddenRows(): string[] {
    return cells()
      .filter((row) => row.length === 1)
      .map(([text = '']) => text);
  }

  it('are counted, with how many of them changed', () => {
    const marked = [...lines(40), ...lines(2, '-', own), ...lines(38), ...lines(6, '+', own)];

    showCode([partOf([...marked, ...lines(90)], { runs: [{ first: 100, last: 105 }] })]);

    expect(hiddenRows().map((text) => text.split('. ')[0])).toEqual([
      '100 lines not shown, 8 of them changed',
      '70 lines not shown, none of them changed',
    ]);
  });

  it('say so when all of them changed, and nothing when that isn’t known', () => {
    const part = partOf([...lines(30), ...lines(30, '+', own)], { runs: [{ first: 0, last: 29 }] });

    showCode([part]);
    expect(hiddenRows()[0]).toMatch(/^30 lines not shown, all of them changed\./);

    cleanup();
    showCode([{ ...part, file: { ...part.file, limits: [{ kind: LimitKind.mismatch }] } }]);
    expect(hiddenRows()[0]).toMatch(/^30 lines not shown\./);
  });

  it('are shown a part at a time, or all of them', () => {
    showCode([partOf(long, { owner: own })]);

    expect(screen.getAllByRole('button').map(textOf)).toEqual([
      'One column',
      'Side by side',
      'Show the whole file',
      'Show 20 after line 5',
      'Show 20 before line 56',
      'Show all 50, from line 6 to line 55',
      'Show 20 after line 66',
      'Show 20 before line 117',
      'Show all 50, from line 67 to line 116',
    ]);
    press('Show 20 after line 5');
    press('Show 20 before line 56');
    expect(hiddenRows()[0]).toMatch(/^10 lines not shown/);
    press('Show all 10, from line 26 to line 35');
    press('Show all 50, from line 67 to line 116');
    expect(hiddenRows()).toEqual([]);
    expect(cells()).toHaveLength(121);
  });

  it('are shown up to the whole file, and hidden again', () => {
    showCode([partOf(long, { owner: own })]);

    pressTheFocused('Show the whole file');
    expect(cells()).toHaveLength(121);
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Show only this code' }),
    );
    press('Show only this code');
    expect(hiddenRows()).toHaveLength(2);
  });

  it('need no button when the whole file is shown at first', () => {
    showCode([partOf(lines(3))]);

    expect(screen.queryByRole('button', { name: /^Show/ })).toBeNull();
  });

  it('are named by their old numbers where the new code doesn’t have them', () => {
    showCode([partOf(lines(100, '-', own), { runs: [{ first: 10, last: 19 }], owner: own })]);

    expect(screen.getByRole('button', { name: 'Show 20 after old line 20' })).toBeDefined();
  });

  it('get the focus when the button that showed them is gone', () => {
    showCode([partOf(long, { owner: own })]);

    pressTheFocused('Show 20 after line 5');
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: /^Show 20 after line 25/ }),
    );
    pressTheFocused('Show all 30, from line 26 to line 55');
    expect(numbersOf(document.activeElement)).toEqual(['26', '26']);
    expect(document.activeElement).toBeInstanceOf(HTMLElement);
    (document.activeElement as HTMLElement).blur();
    press('Side by side');
    expect(document.activeElement).toBe(document.body);
  });

  it('are at most 10,000 at a time, and the button says so', () => {
    showCode([partOf(lines(12_000), { runs: [{ first: 0, last: 9 }] })]);

    expect(hiddenRows()).toEqual([expect.stringMatching(/^11,990 lines not shown/)]);
    expect(screen.getByRole('button', { name: 'Show the next 10,000' })).toBeDefined();
    expect(
      screen.getByRole('button', { name: 'Show 10,000 more lines of the file' }),
    ).toBeDefined();
  });
});

describe('the files of a piece', () => {
  it('are named when there are several, or when it isn’t the file the page already names', () => {
    const template = { ...partOf(lines(1)).file, filePath: 'src/pay.html' };
    const parts = [partOf(lines(1)), partOf(lines(1), { file: template })];

    showCode(parts);
    expect(screen.getAllByRole('heading').map(textOf)).toEqual(['src/pay.ts', 'src/pay.html']);

    cleanup();
    showCode(parts.slice(1));
    expect(screen.getAllByRole('heading').map(textOf)).toEqual(['src/pay.html']);

    cleanup();
    showCode(parts.slice(0, 1));
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByRole('table', { name: 'Code of src/pay.ts' })).toBeDefined();
  });

  it('are named with the characters that hide written out', () => {
    const part = partOf(lines(1));

    showCode([{ ...part, file: { ...part.file, filePath: 'src/\u202epay.ts' } }]);

    expect(screen.getByRole('table', { name: 'Code of src/\\u{202e}pay.ts' })).toBeDefined();
    expect(textOf(screen.getByRole('heading'))).toBe('src/\\u{202e}pay.ts');
  });

  it('have their old path when they were renamed', () => {
    const part = partOf(lines(1));

    showCode([{ ...part, file: { ...part.file, oldFilePath: 'src/old-pay.ts' } }]);

    expect(screen.getByText(/^This file was/).textContent).toBe(
      'This file was src/old-pay.ts before the change.',
    );
  });

  it('are in tables of 500 rows when they are long', () => {
    const container = showCode([partOf(lines(1000, '+', own), { owner: own })]);
    const tables = [...container.querySelectorAll('table')];

    expect(tables.map((table) => table.getAttribute('aria-label'))).toEqual([
      'Code of src/pay.ts, part 1 of 2',
      'Code of src/pay.ts, part 2 of 2',
    ]);
    expect(tables.map((table) => table.querySelectorAll('tbody tr').length)).toEqual([500, 500]);
    expect(container.querySelectorAll('.part-of-code > table')).toHaveLength(2);
  });

  it('say so when none of the lines of the code is known, and can still be shown', () => {
    showCode([partOf(lines(30), { runs: [] })]);

    expect(screen.getByText(/^The analysis doesn’t know which lines of this file/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Show 20 from the start' })).toBeDefined();
    press('Show the whole file');
    expect(cells()).toHaveLength(30);
  });
});

describe('a file that isn’t there as a whole', () => {
  const { binary, notUtf8, tooLarge } = LeftOutReason;
  const { oldText, newText, changedLines, onlyDiff, mismatch } = LimitKind;

  function wordsFor(limits: readonly FileLimit[], part: OpenedPart = partOf(lines(1))): string {
    const container = showCode([{ ...part, file: { ...part.file, limits } }]);

    return textOf(within(container).getByRole('note'));
  }

  const limited: { limits: FileLimit[]; words: string }[] = [
    {
      limits: [{ kind: oldText, reason: tooLarge }],
      words:
        'The old text of this file was left out, because it is larger than 1 MB. The lines that changed are here.',
    },
    {
      limits: [{ kind: newText, reason: notUtf8 }],
      words:
        'The new text of this file was left out, because it is not saved as UTF-8. The lines that changed are here.',
    },
    {
      limits: [
        { kind: oldText, reason: binary },
        { kind: newText, reason: binary },
      ],
      words:
        'The text of this file was left out, because it is not text. The lines that changed are here.',
    },
    {
      limits: [
        { kind: oldText, reason: binary },
        { kind: newText, reason: tooLarge },
      ],
      words:
        'The old text of this file was left out, because it is not text. The new text of this file was left out, because it is larger than 1 MB. The lines that changed are here.',
    },
    {
      limits: [{ kind: changedLines, reason: tooLarge }],
      words:
        'Which lines changed isn’t known: the list of them was left out, because it is larger than 1 MB. A line without a sign can have changed too.',
    },
    {
      limits: [{ kind: onlyDiff }],
      words: 'Only the lines that changed are here, with a few lines around them.',
    },
    {
      limits: [{ kind: mismatch }],
      words:
        'The old and the new text of this file differ in more lines than the analysis lists. A line without a sign can have changed too.',
    },
  ];

  it.each(limited)('says why: $words', ({ limits, words }) => {
    expect(wordsFor(limits)).toBe(words);
  });

  it('says it in other words when the diff has no lines, though the text is there', () => {
    expect(wordsFor([{ kind: changedLines, reason: binary }])).toBe(
      'Which lines changed isn’t known: the diff of this file has none, as for a file that isn’t text. A line without a sign can have changed too.',
    );

    cleanup();

    expect(wordsFor([{ kind: changedLines, reason: notUtf8 }], partOf([]))).toBe(
      'The lines that changed were left out, because the file is not saved as UTF-8.',
    );
  });

  it('says that lines can look the same where characters in them can’t be read', () => {
    const marked = [line('-', 'caf\ufffd', own), line('+', 'caf\ufffd', own)];

    showCode([partOf(marked, { owner: own })]);

    expect(textOf(screen.getByRole('note'))).toBe(
      'The sign \ufffd stands for a character that can’t be read, so lines that differ can look the same.',
    );
  });

  it('says so when it is empty', () => {
    showCode([partOf([])]);

    expect(textOf(screen.getByRole('note'))).toBe('This is an empty file.');
  });

  it('says it when the lines of the code are known, but not here', () => {
    const declared = { count: { base: 0, head: 1 }, isApart: false };

    showCode([partOf(lines(30), { runs: [], declared })]);

    expect(screen.queryByText(/doesn’t know which lines/)).toBeNull();
    expect(screen.getByText('The lines of this code are not here.')).toBeDefined();
  });

  it('doesn’t call the lines that are here the whole file', () => {
    const part = partOf(lines(30), { runs: [{ first: 0, last: 9 }] });

    showCode([{ ...part, file: { ...part.file, mayGoOn: true } }]);
    expect(screen.getByRole('button', { name: 'Show all lines that are here' })).toBeDefined();

    cleanup();

    const rows = part.file.rows.map((row, index) => (index === 20 ? { ...row, skipped: 7 } : row));

    showCode([{ ...part, file: { ...part.file, rows } }]);
    expect(screen.getByRole('button', { name: 'Show all lines that are here' })).toBeDefined();
  });

  it('is named on its button when there are more files', () => {
    const part = partOf(lines(30), { runs: [{ first: 0, last: 9 }] });

    showCode([part, { ...part, file: { ...part.file, filePath: 'src/log.ts' } }]);

    expect(screen.getAllByRole('button', { name: /^Show the whole file/ }).map(textOf)).toEqual([
      'Show the whole file, src/pay.ts',
      'Show the whole file, src/log.ts',
    ]);
  });

  it('says that nothing is here when that is so', () => {
    const limits = [{ kind: changedLines, reason: binary }];

    expect(wordsFor(limits, partOf([]))).toBe(
      'The lines that changed were left out, because they are not text.',
    );
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText(/doesn’t know which lines/)).toBeNull();
  });

  it('says where lines are missing, and that it may go on', () => {
    const part = partOf([line('+', 'a', own), line(' ', 'b')], { owner: own });
    const rows = part.file.rows.map((row, index) => (index === 1 ? { ...row, skipped: 7 } : row));

    showCode([{ ...part, file: { ...part.file, rows, mayGoOn: true } }]);

    expect(cells().map((row) => row.at(-1))).toEqual([
      'a',
      '7 lines were left out here',
      'b',
      'The file may go on here: the rest was left out',
    ]);
  });

  it('counts missing lines apart from the ones it can show', () => {
    const part = partOf(lines(30), { runs: [{ first: 0, last: 9 }] });
    const rows = part.file.rows.map((row, index) => (index === 20 ? { ...row, skipped: 7 } : row));

    showCode([{ ...part, file: { ...part.file, rows } }]);

    expect(cells().at(-1)?.[0]).toMatch(
      /^20 lines not shown, none of them changed, and 7 more that were left out\./,
    );
  });
});

describe('the text of a line', () => {
  it('is text, with the characters that hide written out', () => {
    const container = showCode([
      partOf([line(' ', '<img src=x onerror=alert(1)>\u202e\t// \u200b')]),
    ]);

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('bdi[dir="ltr"]')?.textContent).toBe(
      '<img src=x onerror=alert(1)>\\u{202e}\t// \\u{200b}',
    );
    expect([...container.querySelectorAll('.escape')].map(textOf)).toEqual([
      '\\u{202e}',
      '\\u{200b}',
    ]);
  });

  it('keeps a first word that is longer than a row with the space before it', () => {
    const word = 'x'.repeat(31);
    const container = showCode([partOf([line(' ', `  ${word}`), line(' ', '  short word')])]);

    expect([...container.querySelectorAll('.line-start')].map((part) => part.textContent)).toEqual([
      '  x',
    ]);
    expect(cells().map((row) => row.at(-1))).toEqual([word, 'short word']);
  });

  it('keeps what is read from right to left apart', () => {
    const container = showCode([partOf([line(' ', 'f("שלום", "עולם")')])]);

    expect([...container.querySelectorAll('bdi bdi')].map(textOf)).toEqual(['שלום', 'עולם']);
  });

  it('says how it ends where only that changed', () => {
    const part = partOf([line('+', 'a', own), line('+', 'b', own)], { owner: own });
    const rows = part.file.rows.map((row, index) =>
      index === 0 ? { ...row, end: { before: LineEnd.unix, now: LineEnd.windows } } : row,
    );

    showCode([{ ...part, file: { ...part.file, rows } }]);

    expect(cells().map((row) => row.at(-1))).toEqual([
      'a Only its line ending changed, to a Windows one (CRLF)',
      'b',
    ]);
  });

  it('is there once in a file without a change, also where the two sides are asked for', () => {
    showCode([partOf([line(' ', 'a'), line(' ', 'b')])], { columns: Columns.two });

    expect(cells().map((row) => row.at(-1))).toEqual(['a', 'b']);
    expect(heads()).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Side by side' })).toBeNull();
  });

  it('is cut when it is very long, with a button for the rest', () => {
    const long = line(' ', `${'a'.repeat(2000)}${'b'.repeat(1500)}`);

    showCode([partOf([long, long])]);

    expect(cells()[0]?.at(-1)).toBe(
      `${'a'.repeat(2000)} Show the other 1,500 characters of line 1`,
    );
    pressTheFocused('Show the other 1,500 characters of line 1');
    expect(cells()[0]?.at(-1)).toBe(`${'a'.repeat(2000)}${'b'.repeat(1500)}`);
    expect(document.activeElement).toBe(screen.getAllByRole('row')[1]);
    press('Show the other 1,500 characters of line 2');
    expect(cells().map((row) => row.at(-1)?.length)).toEqual([3500, 3500]);
  });
});
