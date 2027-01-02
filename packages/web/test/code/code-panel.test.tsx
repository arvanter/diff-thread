import {
  EdgeKind,
  FactKind,
  FileDiffStatus,
  LeftOutReason,
  MechanicalReason,
  Side,
  UnresolvedReason,
  type CodeRange,
  type EdgeUse,
  type EdgeUses,
  type FileCode,
  type ReviewPackage,
  type SetAsideFile,
  type StoryStep,
  type SymbolChange,
  type Walkthrough,
} from '@diffthread/core/types';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  circleButtons,
  inPanel,
  isOpen,
  nextInPanel,
  onScreen,
  panel,
  press,
  previousInPanel,
  showStories,
  stopNamed,
  stopNames,
  stops,
  tabTo,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { found } from '../helpers/found.js';
import { markedFile } from '../helpers/marked-file.js';
import { itemsOf, nameOfButton, partNamed, textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import {
  REPO,
  added,
  call,
  fullStep,
  gap,
  modified,
  packageOf,
  removed,
  story,
  symbolAt,
  unchanged,
  useAt,
} from '../helpers/review-package.js';
import { fee, log, main, now, pay, refund, smallChange, tick } from '../helpers/small-change.js';

const toolbarButton = (): HTMLElement => screen.getByRole('button', { name: 'Code panel' });
const title = (): HTMLElement => within(panel()).getByRole('heading', { level: 2 });

const openCard = (name: string | RegExp): void => {
  press(stopNamed(name));
};

const escape = (): void => {
  fireEvent.keyDown(title(), { key: 'Escape' });
};

const markedCards = (): string[] =>
  stops()
    .filter((stop) => stop.getAttribute('aria-current') === 'true')
    .map((stop) => stop.getAttribute('aria-label') ?? '');

/** The code that opens for each press of one of the arrows. */
const openedBy = (arrow: () => HTMLElement, presses: number): string[] =>
  Array.from({ length: presses }, () => {
    press(arrow());

    return textOf(title());
  });

/** Each list under one heading of the panel, with its own title. */
function listsIn(heading: string): [string, string[]][] {
  return [...partNamed(heading).querySelectorAll('h4')].map((head) => [
    textOf(head),
    [...(head.nextElementSibling?.children ?? [])].map(textOf),
  ]);
}

const notes = (): string[] =>
  within(panel())
    .queryAllByRole('list', { name: 'Good to know' })
    .flatMap((list) => [...list.children].map(textOf));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('code panel: a card of the map', () => {
  it('opens its code beside the map, which is not there before', () => {
    showStories(smallChange());

    expect(isOpen()).toBe(false);

    openCard(/^pay, Callers/);

    expect(textOf(title())).toBe('pay');
    expect(within(panel()).getAllByRole('table')).toHaveLength(1);
    expect(screen.getByRole('application', { name: 'Map' })).toBeDefined();
  });

  it('opens unchanged code on the way too, and a tag only leads to its card', () => {
    showStories(smallChange());
    openCard(/^pay, in story 1/);

    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(stopNamed(/^pay, Callers/));

    openCard(/^now, unchanged/);

    expect(textOf(title())).toBe('now');
  });

  it('is a button that says its code is the one that is open, as no other does', () => {
    showStories(smallChange());

    expect(stops().map(({ tagName }) => tagName)).toEqual(stops().map(() => 'BUTTON'));
    expect(markedCards()).toEqual([]);

    openCard(/^log,/);
    openCard(/^refund$/);

    expect(markedCards()).toEqual(['refund']);

    press(inPanel('Close'));

    expect(isOpen()).toBe(false);
    expect(markedCards()).toEqual([]);
  });

  it('leaves the zoom, the open stories and the filter as they are', () => {
    showStories(smallChange());
    press(stopNamed('Story 1: pay'));
    press(tool('Show only', 'Gap (1)'));
    press(tool('Zoom', 'Zoom in'));

    const { zoom } = viewNow();
    const names = stopNames();

    openCard(/^refund/);

    expect(isOpen()).toBe(true);
    expect(viewNow().zoom).toBe(zoom);
    expect(stopNames()).toEqual(names);
    expect(tool('Show only', 'Gap (1)').getAttribute('aria-pressed')).toBe('true');
  });

  it('is not pressed by the second click of a double click on the card', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);
    fireEvent.click(inPanel('Close'), { detail: 2 });

    expect(isOpen()).toBe(true);

    fireEvent.click(nextInPanel(), { detail: 1 });
    fireEvent.click(nextInPanel(), { detail: 2 });

    expect(textOf(title())).toBe('log');
  });

  it('is explained in the legend while there is one', () => {
    showStories(smallChange());

    const legend = (): string =>
      textOf(screen.getByRole('region', { name: 'What the marks mean' }));

    expect(legend()).not.toContain('The code that is open');

    openCard(/^refund/);

    expect(legend()).toContain('The code that is open');

    press(inPanel('Reading order'));

    expect(legend()).not.toContain('The code that is open');
  });
});

describe('code panel: a piece of code', () => {
  it('has its name, file and line, story, kind, change and lines above the code', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(textOf(panel())).toContain(
      'pay src/pay.ts:3, story 1 function, changed, 2 lines added, 1 removed',
    );
    expect(textOf(within(panel()).getByRole('table'))).toContain('return gateway.send(amount);');
  });

  it('has each fact with what it means', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(notes()).toEqual([
      'Callers not updated. The way this code is declared changed, such as its parameters or types, but some code that references it directly did not. That can be fine: check that the unchanged code still fits.',
      'Gap. This code references something, but the code alone doesn’t say what. One piece of code can have more than one: the Gaps section lists them all.',
    ]);

    openCard(/^log,/);

    expect(notes()).toContain(
      'Widely used, by 12 pieces of code. At least 3 pieces of code reference this, so a mistake here reaches further.',
    );
  });

  it('says that no changed test imports the code, and what that doesn’t mean', () => {
    const { walkthrough, ...rest } = smallChange();
    const facts = [{ kind: FactKind.noChangedTest, symbol: pay }];

    showStories({ ...rest, walkthrough: { ...walkthrough, facts } });
    openCard(/^pay, Gap/);

    const about = within(within(panel()).getByRole('list', { name: 'Good to know' }))
      .getAllByRole('listitem')
      .filter((note) => textOf(note).startsWith('No changed test'));

    expect(about.map(textOf)).toEqual([
      'No changed test. No test file that this change adds or modifies imports this code. Older tests may still cover it, and so may a test that gets to it through other code. Importing a class counts for all its methods. Code that isn’t exported mostly has this mark too, as a test can’t import it directly.',
    ]);
    expect(about.map(({ className }) => className)).toEqual(['']);
  });

  it('writes out each circle that closes there, and no other', () => {
    const { walkthrough, ...rest } = smallChange();
    const circlesHere = (): string[][] =>
      [...panel().querySelectorAll<HTMLElement>('.circle')].map(itemsOf);

    showStories({
      ...rest,
      walkthrough: {
        ...walkthrough,
        facts: [
          ...walkthrough.facts,
          { kind: FactKind.circularDependency, from: log, to: pay, path: [pay, log, pay] },
        ],
      },
    });
    openCard(/^tick,/);

    expect(circlesHere()).toEqual([
      [
        'tick src/clock.ts:6, story 1',
        'references now src/clock.ts:1, unchanged code',
        'references tick again',
      ],
    ]);

    openCard(/^pay, Callers/);

    expect(circlesHere()).toEqual([
      ['pay src/pay.ts:3, story 1', 'references log src/log.ts:1, story 1', 'references pay again'],
    ]);
  });

  it('says that removed code was used widely, not that it still is', () => {
    const { walkthrough, ...rest } = smallChange();

    showStories({
      ...rest,
      walkthrough: {
        ...walkthrough,
        facts: [{ kind: FactKind.widelyUsed, symbol: fee, users: 4 }],
      },
    });
    openCard(/^fee,/);

    expect(notes()[0]).toBe(
      'Widely used, by 4 pieces of code. They are the ones in the old code: check that none of them still needs it.',
    );
  });

  it('names the gaps without a label by their place, whatever their reasons are', () => {
    const { walkthrough } = smallChange();
    const { anyTyped, noSymbol } = UnresolvedReason;
    const gapAt = (line: number, reason: UnresolvedReason): EdgeUses => ({
      edge: gap(refund, `at ${String(line)}`, reason),
      uses: [useAt(line)],
    });

    showStories({
      walkthrough: {
        ...walkthrough,
        facts: [{ kind: FactKind.gap, symbol: refund }],
        edgeUses: [
          ...walkthrough.edgeUses,
          gapAt(43, anyTyped),
          gapAt(42, noSymbol),
          gapAt(41, anyTyped),
        ],
      },
      sources: [],
      setAside: [],
    });
    openCard(/^refund/);

    expect(notes()[0]).toContain('Not in the lines below: at 41, at 42, at 43.');
  });

  it('names a gap whose line is not in the package, which has no label in the code', () => {
    const { walkthrough } = smallChange();

    showStories({ walkthrough, sources: [], setAside: [] });
    openCard(/^pay, Callers/);

    expect(textOf(panel())).toContain('Gap: gateway.send(...).');
    expect(notes().join(' ')).not.toContain('gateway.send');

    cleanup();
    showStories({
      walkthrough: {
        ...walkthrough,
        edgeUses: [
          ...walkthrough.edgeUses.map((entry) =>
            entry.edge.resolved ? entry : { ...entry, uses: [useAt(40)] },
          ),
          { edge: gap(refund, 'hooks.done()', UnresolvedReason.noSymbol), uses: [useAt(41)] },
          { edge: gap(pay, 'hooks.paid()', UnresolvedReason.noSymbol), uses: [useAt(42)] },
        ],
      },
      sources: [],
      setAside: [],
    });
    openCard(/^pay, Callers/);

    expect(notes().join(' ')).toMatch(
      /Not in the lines below: (gateway\.send\(\.\.\.\), hooks\.paid\(\)|hooks\.paid\(\), gateway\.send\(\.\.\.\))\./,
    );
  });
});

describe('a long line that is shown as a whole', () => {
  const side = Side.head;
  const box = symbolAt('src/box.ts', 'Box');
  const fill = symbolAt('src/box.ts', 'Box.fill');
  const code = markedFile('src/box.ts', [' class Box {', `+  fill = '${'x'.repeat(3000)}';`, ' }']);
  const other = markedFile('src/log.ts', ['+export const log = 1;']);
  const button = 'Show the other 1,012 characters of line 2';

  const isCut = (): boolean => within(panel()).queryByRole('button', { name: button }) !== null;

  function showBox(): void {
    showStories(
      packageOf(
        {
          stories: [
            story(
              modified(box, code.hunk()),
              fullStep(added(fill, code.hunk()), 1),
              fullStep(added(log, other.hunk()), 2),
            ),
          ],
          edgeUses: [{ edge: call(box, log), uses: [useAt(3)] }],
          symbolRanges: [
            { symbol: box, ranges: [{ side, filePath: 'src/box.ts', startLine: 1, endLine: 3 }] },
            { symbol: fill, ranges: [{ side, filePath: 'src/box.ts', startLine: 2, endLine: 2 }] },
          ],
        },
        { sources: [code.source, other.source] },
      ),
    );
    openCard(/^Box$/);
    press(inPanel(button));
  }

  it('is still whole on the way back from code in another file', () => {
    showBox();
    press(inPanel('log'));
    press(inPanel('Back to Box'));

    expect(textOf(title())).toBe('Box');
    expect(isCut()).toBe(false);
  });

  it('is whole only in the code where that was picked, also when the next is in the same file', () => {
    showBox();
    expect(isCut()).toBe(false);

    press(nextInPanel());
    expect(isCut()).toBe(true);
  });
});

const FILE = 'src/code.ts';
const code = symbolAt(FILE, 'code');
const other = symbolAt('src/other.ts', 'other');

function rangesIn(filePath: string, side: Side, ...lines: [number, number][]): CodeRange[] {
  return lines.map(([startLine, endLine]) => ({ side, filePath, startLine, endLine }));
}

const both = [...rangesIn(FILE, Side.base, [1, 2]), ...rangesIn(FILE, Side.head, [1, 2])];

interface Situation {
  change?: SymbolChange;
  ranges?: CodeRange[];
  sources: FileCode[];
  parts?: Partial<Walkthrough>;
  setAside?: SetAsideFile[];
}

/** `other`, which uses `code`, and `code` itself, changed or on the way to a third piece. */
function changeWith({
  change,
  ranges = both,
  sources,
  parts,
  setAside = [],
}: Situation): ReviewPackage {
  const last = fullStep(modified(symbolAt('src/last.ts', 'last')), 1);

  return packageOf(
    {
      stories: [
        change === undefined
          ? story(modified(other), { ...last, via: [code] })
          : story(modified(other), fullStep(change, 1)),
      ],
      edgeUses: [{ edge: call(other, code), uses: [useAt(3)] }],
      symbolRanges: [{ symbol: code, ranges }],
      ...(change === undefined
        ? { context: { symbols: [unchanged(code, 1)], edges: [], frontier: [] } }
        : {}),
      ...parts,
    },
    { sources, setAside },
  );
}

describe('code panel: what is special about code, in words', () => {
  const same = markedFile(FILE, [' a', ' b']);
  const changed = markedFile(FILE, [' a', '-b', '+c']);
  const twice = markedFile(FILE, ['+a', ' b', '+c']);
  const inFirstLine = modified(code, twice.hunk(0, 0));
  const inTwoPlaces = markedFile(FILE, ['-a', '+A', ' b', ' c', '-d', '+D']);
  const moved = markedFile(FILE, ['-a', ' b', ' c', '+a']);

  const situations: { about: string; situation: Situation; says: string }[] = [
    {
      about: 'added',
      situation: {
        change: added(code, twice.hunk(2, 2)),
        ranges: rangesIn(FILE, Side.head, [3, 3]),
        sources: [twice.source],
      },
      says: 'Only the new code has this. A piece that moved to another file, or got another name, counts as removed there and added here.',
    },
    {
      about: 'removed',
      situation: {
        change: removed(code, changed.hunk(1, 1)),
        ranges: rangesIn(FILE, Side.base, [2, 2]),
        sources: [changed.source],
      },
      says: 'Only the old code has this. A piece that moved to another file, or got another name, counts as removed here and added there.',
    },
    {
      about: 'without a changed line of its own',
      situation: { change: { ...modified(code), line: 1 }, sources: [same.source] },
      says: 'None of the changed lines is its own: lines around it changed it, or a line that it shares with other code.',
    },
    {
      about: 'written in several places of a file',
      situation: {
        change: modified(code, twice.hunk(0, 0), twice.hunk(2, 2)),
        ranges: rangesIn(FILE, Side.head, [1, 1], [3, 3]),
        sources: [twice.source],
      },
      says: 'Its code is in 2 places in this file.',
    },
    {
      about: 'written in several files',
      situation: {
        change: inFirstLine,
        ranges: [
          ...rangesIn(FILE, Side.head, [1, 1]),
          ...rangesIn('src/more.html', Side.head, [1, 1]),
        ],
        sources: [twice.source, markedFile('src/more.html', [' <b>']).source],
      },
      says: 'Its code is in 2 files.',
    },
    {
      about: 'changed in two places, each with its old lines apart from its new ones',
      situation: {
        change: modified(code, inTwoPlaces.hunk(0, 0), inTwoPlaces.hunk(4, 4)),
        ranges: [Side.base, Side.head].flatMap((side) => rangesIn(FILE, side, [1, 1], [4, 4])),
        sources: [inTwoPlaces.source],
      },
      says: 'Its code is in 2 places in this file.',
    },
    {
      about: 'somewhere else in its file than before',
      situation: {
        change: modified(code, moved.hunk()),
        ranges: [...rangesIn(FILE, Side.base, [1, 1]), ...rangesIn(FILE, Side.head, [3, 3])],
        sources: [moved.source],
      },
      says: 'Its old code and its new code are in different places in this file.',
    },
    {
      about: 'in another file than before',
      situation: {
        change: inFirstLine,
        ranges: [
          ...rangesIn('src/more.html', Side.base, [1, 1]),
          ...rangesIn(FILE, Side.head, [1, 1]),
        ],
        sources: [twice.source, markedFile('src/more.html', [' <b>']).source],
      },
      says: 'Its old code and its new code are in different files.',
    },
    {
      about: 'unchanged',
      situation: { sources: [same.source] },
      says: 'It is here because it references changed code or is referenced by it, directly or through other code.',
    },
    {
      about: 'unchanged, and only in the old code',
      situation: { ranges: rangesIn(FILE, Side.base, [1, 2]), sources: [same.source] },
      says: 'Only the old code has this, but it isn’t listed as removed. That happens when the class around it gets another name, for example.',
    },
    {
      about: 'in a changed generated file',
      situation: {
        sources: [changed.source],
        parts: {
          mechanicalChanges: [{ repoId: REPO, filePath: FILE, reason: MechanicalReason.generated }],
        },
        setAside: [
          {
            repoId: REPO,
            filePath: FILE,
            status: FileDiffStatus.modified,
            hunks: [changed.hunk()],
          },
        ],
      },
      says: 'It is in a changed generated file, which is set aside as a whole. So the analysis doesn’t say whether this code changed.',
    },
  ];

  it.each(situations)('$about', ({ situation, says }) => {
    showStories(changeWith(situation));
    openCard(/^code/);

    expect(notes()).toEqual([says]);
  });

  it('says nothing more about changed code with lines of its own in one place', () => {
    showStories(
      changeWith({ change: modified(code, changed.hunk(1, 2)), sources: [changed.source] }),
    );
    openCard(/^code/);

    expect(within(panel()).queryByRole('list', { name: 'Good to know' })).toBeNull();
    expect(textOf(panel())).toContain('code src/code.ts:2, story 1 function, changed');
  });

  it('says above the code too that no changed line is its own', () => {
    showStories(changeWith({ change: { ...modified(code), line: 1 }, sources: [same.source] }));
    openCard(/^code/);

    expect(textOf(panel())).toContain('function, changed, no changed line of its own');
  });

  it('calls code around the change unchanged, where a piece has its kind and change', () => {
    showStories(changeWith({ sources: [same.source] }));
    openCard(/^code/);

    expect(textOf(panel())).toContain('code src/code.ts:1 unchanged code');
  });

  it('gives the old path of a renamed file', () => {
    const renamed = markedFile(FILE, [' a', '-b', '+c'], { oldFilePath: 'src/old.ts' });

    showStories(
      packageOf(
        {
          stories: [story({ ...modified(code, renamed.hunk(1, 2)), oldFilePath: 'src/old.ts' })],
          symbolRanges: [{ symbol: code, ranges: rangesIn(FILE, Side.head, [1, 2]) }],
        },
        { sources: [renamed.source] },
      ),
    );
    openCard(/^code/);

    expect(textOf(panel())).toContain('This file was src/old.ts before the change.');
  });

  it('gives the reason for a text that is not in the package, and the changed lines all the same', () => {
    showStories(
      packageOf(
        { stories: [story(modified(code, changed.hunk(1, 2)))] },
        {
          sources: [
            {
              repoId: REPO,
              base: { filePath: FILE, leftOut: LeftOutReason.tooLarge },
              head: { filePath: FILE, leftOut: LeftOutReason.tooLarge },
            },
          ],
        },
      ),
    );
    openCard(/^code/);

    expect(textOf(panel())).toContain(
      'The text of this file was left out, because it is larger than 1 MB. The lines that changed are here.',
    );
    expect(textOf(within(panel()).getByRole('table'))).toMatch(/−removedb.*\+addedc/);
  });
});

describe('code panel: what code uses and what uses it', () => {
  it('lists changed and unchanged code apart, each with its place and the lines', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(listsIn('References')).toEqual([
      ['Changed code', ['log src/log.ts:1, story 1. Called here, line 3.']],
    ]);
    expect(listsIn('Referenced by')).toEqual([
      ['Changed code', ['refund src/pay.ts:8, story 2. Calls it, line 8.']],
      ['Unchanged code', ['main src/main.ts:3. Calls it, line 3.']],
    ]);
  });

  it('says what is missing: the callers left out, what is behind a gap, and what is never listed', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(textOf(partNamed('Referenced by'))).toContain(
      '7 more callers were not loaded, so they are not listed.',
    );
    expect(textOf(panel())).not.toContain('both lists');
    expect(textOf(partNamed('References'))).toContain(
      'What a gap leads to isn’t known, so it isn’t listed.',
    );
    expect(textOf(panel())).toContain(
      'Not listed: packages, tests, and references that the change took out while the code at both ends stayed. The methods of a class have lists of their own.',
    );
  });

  it('says what no list can hold, so that an empty one is not read as a promise', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(textOf(panel())).toContain(
      'Both lists can miss more: code outside this project, and what the code alone doesn’t show, such as a reference through an interface, to a value that is passed in, or to a field of plain data.',
    );
    expect(textOf(panel())).not.toContain('Gaps in unchanged code');

    press(inPanel('main'));

    expect(textOf(panel())).toContain('Gaps in unchanged code have no label.');
  });

  it('says when it is one caller that is missing', () => {
    const { walkthrough, ...rest } = smallChange();
    const { context } = walkthrough;

    showStories({
      ...rest,
      walkthrough: {
        ...walkthrough,
        context: {
          ...context,
          frontier: context.frontier.map((entry) => ({ ...entry, hiddenCallers: 1 })),
        },
      },
    });
    openCard(/^pay, Callers/);

    expect(textOf(partNamed('Referenced by'))).toContain(
      '1 more caller was not loaded, so it is not listed.',
    );
  });

  it('says for code around the change that both lists miss some, or can', () => {
    showStories(smallChange());
    openCard(/^now, unchanged/);

    expect(textOf(panel())).toContain('Loading stopped at this code, so both lists miss some.');

    openCard(/^pay, Callers/);
    press(inPanel('main'));

    expect(textOf(panel())).toContain(
      'The analysis looks only so far around the change, so for unchanged code both lists can miss some.',
    );
    expect(textOf(partNamed('Referenced by'))).toContain('None found.');
  });

  it('says of a use that only the old code had that it was there', () => {
    showStories(smallChange());
    openCard(/^refund$/);

    expect(listsIn('References')).toEqual([
      [
        'Changed code',
        [
          'pay src/pay.ts:3, story 1. Called here, line 8.',
          'fee src/fee.ts:1 in the old code, story 2. Called here, line 7 in the old code.',
        ],
      ],
    ]);
  });

  it('names every kind of use, with the lines in each file and on each side', () => {
    const { walkthrough, ...rest } = smallChange();
    const usedAsType = { ...call(pay, log), kind: EdgeKind.typeUsage };

    showStories({
      ...rest,
      walkthrough: {
        ...walkthrough,
        edgeUses: [
          ...walkthrough.edgeUses,
          {
            edge: { ...call(pay, log), kind: EdgeKind.reference },
            uses: [useAt(2), useAt(9, { filePath: 'src/pay.html' })],
          },
          { edge: usedAsType, uses: [useAt(1, { side: Side.base })] },
        ],
      },
    });
    openCard(/^pay, Callers/);

    const uses = 'here, lines 2, 3, src/pay.html, line 9, line 1 in the old code.';

    expect(listsIn('References')).toEqual([
      [
        'Changed code',
        [`log src/log.ts:1, story 1. Called, referenced and referenced as a type ${uses}`],
      ],
    ]);

    press(inPanel('log'));

    expect(listsIn('Referenced by')).toEqual([
      [
        'Changed code',
        [
          `pay src/pay.ts:3, story 1. Calls it, references it and references it as a type${uses.replace('here', '')}`,
        ],
      ],
    ]);
  });

  it('lists code of a changed generated file apart, and says so', () => {
    const { walkthrough, ...rest } = smallChange();

    showStories({
      ...rest,
      walkthrough: {
        ...walkthrough,
        mechanicalChanges: [
          { repoId: REPO, filePath: main.filePath, reason: MechanicalReason.generated },
        ],
      },
    });
    openCard(/^pay, Callers/);

    expect(listsIn('Referenced by').at(-1)).toEqual([
      'Other code',
      ['main src/main.ts:3, in a changed generated file. Calls it, line 3.'],
    ]);
  });

  it('says so where the place of a use isn’t known', () => {
    const { walkthrough, ...rest } = smallChange();

    showStories({
      ...rest,
      walkthrough: {
        ...walkthrough,
        edgeUses: [{ edge: call(fee, refund), uses: [] }],
      },
    });
    openCard(/^refund/);

    expect(listsIn('References')).toEqual([
      [
        'Changed code',
        ['fee src/fee.ts:1 in the old code, story 2. Called here, at a place that isn’t known.'],
      ],
    ]);
  });

  it('lists code that only the old side has apart from unchanged code', () => {
    const { walkthrough, ...rest } = smallChange();

    showStories({
      ...rest,
      walkthrough: {
        ...walkthrough,
        symbolRanges: walkthrough.symbolRanges.map((entry) =>
          entry.symbol === main
            ? { ...entry, ranges: entry.ranges.filter(({ side }) => side === Side.base) }
            : entry,
        ),
      },
    });
    openCard(/^pay, Callers/);

    expect(listsIn('Referenced by').at(-1)).toEqual([
      'Other code',
      ['main src/main.ts:3 in the old code, not listed as removed. Calls it, line 3.'],
    ]);
  });

  it('opens the code that is picked, marks its card, and goes back step by step', () => {
    showStories(smallChange());
    openCard(/^refund$/);
    press(inPanel('pay'));

    expect(textOf(title())).toBe('pay');
    expect(markedCards()).toEqual([stopNamed(/^pay, Callers/).getAttribute('aria-label')]);

    press(inPanel('main'));

    expect(textOf(title())).toBe('main');
    expect(markedCards()).toEqual([]);

    press(inPanel('Back to pay'));
    press(inPanel('Back to refund'));

    expect(textOf(title())).toBe('refund');
    expect(markedCards()).toEqual(['refund']);
    expect(within(panel()).queryByRole('button', { name: /^Back/ })).toBeNull();
  });

  it('marks the card in the story where the reviewer is, when more stories have one', () => {
    const [first, second, third, fourth] = ['first', 'second', 'third', 'fourth'].map((name) =>
      modified(symbolAt('src/a.ts', name)),
    );
    const on = (next = modified(other)): StoryStep => ({ ...fullStep(next, 1), via: [code] });

    showStories(
      packageOf({
        stories: [
          story(first ?? modified(other), on(second)),
          story(third ?? modified(other), on(fourth)),
        ],
        edgeUses: [first, third].flatMap((change) =>
          change === undefined ? [] : [{ edge: call(change.symbol, code), uses: [useAt(1)] }],
        ),
        context: { symbols: [unchanged(code, 1)], edges: [], frontier: [] },
      }),
    );
    openCard(/^third/);
    press(inPanel('code'));

    const [marked, ...more] = stops().filter((stop) => stop.hasAttribute('aria-current'));

    expect(more).toEqual([]);
    expect(marked?.closest(SHARED_PARTS.box)).toBe(stopNamed(/^third/).closest(SHARED_PARTS.box));
  });

  it('opens another piece of which changed lines are in view, by the label above them', () => {
    showStories(smallChange());
    openCard(/^refund$/);
    press(inPanel('Whole file'));

    const labels = within(within(panel()).getByRole('table')).getAllByRole('button');

    expect(labels.map(textOf)).toEqual(['pay']);

    press(within(within(panel()).getByRole('table')).getByRole('button', { name: 'pay' }));

    expect(textOf(title())).toBe('pay');

    press(inPanel('Back to refund'));

    expect(textOf(within(panel()).getByRole('table'))).toContain('// payments');
  });
});

describe('code panel: a link', () => {
  const [inPayFile, inTemplate] = [
    (line: number): EdgeUse => useAt(line, { end: { line, column: 5 } }),
    { filePath: 'src/pay.html' },
  ];

  /**
   * The small change, in which `pay` uses `log` at these places. Without any, the link is the other
   * way round, as from a shared template to the component that uses it.
   */
  function changeWithUses(...uses: EdgeUse[]): ReviewPackage {
    const { walkthrough, ...rest } = smallChange();

    return {
      ...rest,
      walkthrough: {
        ...walkthrough,
        edgeUses: walkthrough.edgeUses.map((entry) =>
          entry.edge.from === pay && !('reason' in entry.edge)
            ? { edge: uses.length === 0 ? call(log, pay) : entry.edge, uses }
            : entry,
        ),
      },
    };
  }

  const bar = (): HTMLElement => within(panel()).getByRole('group', { name: 'The link' });
  const inBar = (): string[] => within(bar()).getAllByRole('button').map(nameOfButton);
  const says = (): string => textOf(bar().querySelector('p') ?? bar());
  const opened = (): Element | null => document.getElementById('opened-spot');

  const openPayUsesLog = (): void => {
    openCard(/^pay, Callers/);
    press(inPanel(/: pay (?:references|referenced) log$/));
  };

  it('opens from the lines in either list, at the code that uses the other', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(textOf(inPanel('line 3: pay references log'))).toBe('line 3');

    press(inPanel('line 3: pay references log'));

    expect(textOf(title())).toBe('pay');
    expect(says()).toBe('pay references log: line 3.');
    expect(textOf(opened() ?? panel())).toBe('Called here: log. On a line that changed.');

    press(inPanel('line 8: refund references pay'));

    expect(textOf(title())).toBe('refund');
    expect(says()).toBe('refund references pay: line 8.');
  });

  it('is not there while code is open by itself', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(within(panel()).queryByRole('group', { name: 'The link' })).toBeNull();
    expect(panel().querySelectorAll('mark[data-place]')).toHaveLength(0);
  });

  const situations: { about: string; uses: EdgeUse[]; words: string }[] = [
    { about: 'in one place', uses: [inPayFile(3)], words: 'pay references log: line 3.' },
    {
      about: 'in several places',
      uses: [inPayFile(2), inPayFile(3)],
      words: 'pay references log: place 1 of 2, line 2.',
    },
    {
      about: 'only in the old code',
      uses: [useAt(3, { side: Side.base })],
      words: 'pay referenced log: line 3 in the old code.',
    },
    {
      about: 'in a line that is not there',
      uses: [useAt(9, inTemplate)],
      words: 'pay references log: src/pay.html, line 9, which isn’t among the lines below.',
    },
    {
      about: 'somewhere in a template',
      uses: [useAt(1, { ...inTemplate, exact: false })],
      words:
        'pay references log: src/pay.html, somewhere in the template, which isn’t among the lines below.',
    },
    {
      about: 'at a place that isn’t known',
      uses: [],
      words: 'pay references log: at a place that isn’t known.',
    },
  ];

  it.each(situations)('says where the use is: $about', ({ uses, words }) => {
    showStories(changeWithUses(...uses));
    openPayUsesLog();

    expect(says()).toBe(words);
  });

  it('goes through its places in turn, while the focus stays on the button', () => {
    showStories(changeWithUses(inPayFile(2), inPayFile(3), inPayFile(4)));
    openPayUsesLog();
    inPanel('Next place').focus();

    const seen = ['Next place', 'Next place', 'Next place', 'Previous place'].map((name) => {
      press(inPanel(name));

      return [
        says(),
        textOf(opened() ?? panel()),
        nameOfButton(document.activeElement as HTMLElement),
      ];
    });

    expect(seen).toEqual([
      [
        'pay references log: place 2 of 3, line 3.',
        'Called here: log. Place 2 of 3, on a line that changed.',
        'Next place',
      ],
      [
        'pay references log: place 3 of 3, line 4.',
        'Called here: log. Place 3 of 3, on a line that changed.',
        'Next place',
      ],
      [
        'pay references log: place 1 of 3, line 2.',
        'Called here: log. Place 1 of 3, on a line that didn’t change.',
        'Next place',
      ],
      [
        'pay references log: place 3 of 3, line 4.',
        'Called here: log. Place 3 of 3, on a line that changed.',
        'Next place',
      ],
    ]);
  });

  it('tells a screen reader which place it goes to', () => {
    showStories(changeWithUses(inPayFile(2), inPayFile(3)));
    openPayUsesLog();

    expect(textOf(bar().querySelector('[aria-live="polite"]') ?? bar())).toBe(
      'place 1 of 2, line 2',
    );
  });

  it('has buttons for other places only when there are any, and one for the code at the other end', () => {
    showStories(smallChange());
    openPayUsesLog();

    expect(inBar()).toEqual(['Open log']);

    press(inPanel('Open log'));

    expect(textOf(title())).toBe('log');
    cleanup();
    showStories(changeWithUses(inPayFile(2), inPayFile(3)));
    openPayUsesLog();

    expect(inBar()).toEqual(['Previous place', 'Next place', 'Open log']);
  });

  it('is there again on the way back, at the place it was at', () => {
    showStories(changeWithUses(inPayFile(2), inPayFile(3)));
    openPayUsesLog();
    press(inPanel('Next place'));
    press(inPanel('Open log'));
    press(inPanel('Back to pay'));

    expect(says()).toBe('pay references log: place 2 of 2, line 3.');

    press(inPanel('Back to pay as a whole'));

    expect(within(panel()).queryByRole('group', { name: 'The link' })).toBeNull();
  });

  it('gives the focus to its place, or to the name of the code when no place is known', () => {
    showStories(smallChange());
    openPayUsesLog();

    expect(document.activeElement).toBe(opened());

    cleanup();
    showStories(changeWithUses());
    openPayUsesLog();

    expect(document.activeElement).toBe(title());
  });
});

describe('code panel: a circle', () => {
  const list = (): HTMLElement =>
    within(panel()).getByRole('list', { name: 'The steps of the circle' });
  const steps = (): Element[] => [...list().children];
  const saidIn = (step: Element): string => textOf(step.querySelector('p') ?? step);
  const lineIn = (step: Element): string =>
    [...step.querySelectorAll('.number, .line-text')].map(textOf).join(' ');
  const bar = (): HTMLElement => within(panel()).getByRole('group', { name: 'The circle' });
  const saidInBar = (): string => textOf(bar().querySelector('p') ?? bar());
  const inBar = (): string[] => within(bar()).getAllByRole('button').map(nameOfButton);

  const openCircle = (index = 0): void => {
    press(circleButtons()[index] ?? panel());
  };

  function changeWithCircles(
    parts: Partial<Walkthrough>,
    rest: Partial<ReviewPackage> = {},
  ): ReviewPackage {
    const change = smallChange();

    return { ...change, ...rest, walkthrough: { ...change.walkthrough, ...parts } };
  }

  const TWO_AT_PAY = [log, refund].map((from) => ({
    kind: FactKind.circularDependency,
    from,
    to: pay,
    path: [pay, from, pay],
  }));

  it('opens from the chip on its card, with each step and the line that makes it', () => {
    showStories(smallChange());
    openCircle();

    expect(textOf(title())).toBe('Circular dependency');
    expect(document.activeElement).toBe(title());
    expect(textOf(panel())).toContain('It closes at tick src/clock.ts:6, story 1');
    expect(saidInBar()).toBe('tick → now → tick.');
    expect(steps().map(saidIn)).toEqual([
      'tick references now: src/clock.ts, line 6.',
      'now references tick: src/clock.ts, line 2.',
    ]);
    expect(steps().map(lineIn)).toEqual(['6 return now() + 1;', '2 return tick();']);
    expect([...list().querySelectorAll('mark[data-place="open"]')].map(textOf)).toEqual([
      'return',
      'return',
    ]);
  });

  it('opens the code at the line of a step, and Back leads to the circle again', () => {
    showStories(smallChange());
    openCircle();
    press(inPanel('src/clock.ts, line 2: now references tick'));

    expect(textOf(title())).toBe('now');
    expect(textOf(document.activeElement ?? panel())).toMatch(/^Called here: tick\./);

    press(inPanel('Back to the circle'));

    expect(textOf(title())).toBe('Circular dependency');
    expect(steps()).toHaveLength(2);
  });

  it('takes the first call or other use in the new code, and says how many more places there are', () => {
    const { walkthrough } = smallChange();
    const asType = { ...call(tick, now), kind: EdgeKind.typeUsage };

    showStories(
      changeWithCircles({
        edgeUses: [
          ...walkthrough.edgeUses.filter(({ edge }) => edge.from !== tick),
          { edge: asType, uses: [useAt(5)] },
          { edge: call(tick, now), uses: [useAt(6), useAt(7)] },
        ],
      }),
    );
    openCircle();

    expect(steps().map(saidIn)[0]).toBe(
      'tick references now: src/clock.ts, line 6, and 2 more places.',
    );

    press(inPanel('src/clock.ts, line 6: tick references now'));

    expect(textOf(within(panel()).getByRole('group', { name: 'The link' }))).toMatch(
      /^tick references now: place 2 of 3, line 6\./,
    );
  });

  it('goes through all that close at one piece, while the focus stays on the button', () => {
    showStories(changeWithCircles({ facts: TWO_AT_PAY }));
    openCircle();

    const next = inPanel('Next circle');

    expect(inBar()).toEqual(['Previous circle', 'Next circle', 'Open pay']);
    expect(saidInBar()).toBe('pay → log → pay: circle 1 of 2.');

    next.focus();
    press(next);

    expect(saidInBar()).toBe('pay → refund → pay: circle 2 of 2.');
    expect(steps().map(saidIn)[1]).toBe('refund references pay: src/pay.ts, line 8.');
    expect(document.activeElement).toBe(next);

    press(next);

    expect(saidInBar()).toBe('pay → log → pay: circle 1 of 2.');

    press(inPanel('Previous circle'));

    expect(saidInBar()).toBe('pay → refund → pay: circle 2 of 2.');
  });

  it('has buttons for other circles only when there are any, and one for the code where it closes', () => {
    showStories(smallChange());
    openCircle();

    expect(inBar()).toEqual(['Open tick']);

    press(inPanel('Open tick'));

    expect(textOf(title())).toBe('tick');
  });

  it('says so where the place of a step isn’t known, and where its line isn’t in the package', () => {
    const { walkthrough } = smallChange();

    showStories(
      changeWithCircles({
        facts: TWO_AT_PAY,
        edgeUses: walkthrough.edgeUses.map((entry) =>
          entry.edge.from === pay && !('reason' in entry.edge)
            ? { ...entry, uses: [useAt(40)] }
            : entry,
        ),
      }),
    );
    openCircle();

    const [first, second] = steps();

    expect(first && saidIn(first)).toBe(
      'pay references log: src/pay.ts, line 40. The text of this line isn’t here.',
    );
    expect(second && saidIn(second)).toBe('log references pay: at a place that isn’t known.');
    expect(second?.querySelectorAll('button, table')).toHaveLength(0);
  });

  it('opens from the notes on the code where it closes, and Back leads there', () => {
    showStories(changeWithCircles({ facts: TWO_AT_PAY }));
    openCard(/^pay, 2 circular/);

    const follow = within(panel()).getAllByRole('button', { name: 'Follow this circle' });

    expect(follow).toHaveLength(2);

    press(follow[1] ?? panel());

    expect(saidInBar()).toBe('pay → refund → pay: circle 2 of 2.');

    press(inPanel('Back to pay'));

    expect(textOf(title())).toBe('pay');
  });

  it('says which one comes next only in full screen, as the map says it otherwise', () => {
    const live = (): string[] =>
      [...panel().querySelectorAll('[aria-live="polite"][aria-atomic="true"]')].map(textOf);

    showStories(changeWithCircles({ facts: TWO_AT_PAY }));
    openCard(/^pay, 2 circular/);
    press(within(panel()).getAllByRole('button', { name: 'Follow this circle' })[0] ?? panel());

    expect(live()).toEqual([]);

    press(inPanel('Full screen'));
    press(inPanel('Next circle'));

    expect(live()).toEqual(['pay → refund → pay: circle 2 of 2.']);
  });

  it('shows a long line as a whole when asked to, and still does on the way back', () => {
    const file = markedFile('src/clock.ts', [
      ' export function now() {',
      ' return tick();',
      ' }',
      `+ return now(${'x'.repeat(3000)});`,
    ]);
    const { walkthrough } = smallChange();
    const isCut = (): boolean =>
      within(panel()).queryByRole('button', { name: /^Show the other/ }) !== null;

    showStories(
      changeWithCircles(
        {
          edgeUses: [
            ...walkthrough.edgeUses.filter(({ edge }) => edge.from !== tick),
            { edge: call(tick, now), uses: [useAt(4)] },
          ],
        },
        { sources: [file.source] },
      ),
    );
    openCircle();

    expect(isCut()).toBe(true);

    inPanel(/^Show the other/).focus();
    press(inPanel(/^Show the other/));

    expect(isCut()).toBe(false);
    expect(document.activeElement?.tagName).toBe('TR');
    expect(textOf(document.activeElement ?? panel())).toContain('return now(xxx');

    press(inPanel('Open tick'));
    press(inPanel('Back to the circle'));

    expect(isCut()).toBe(false);
  });
});

describe('code panel: the reading order', () => {
  it('is what the button in the toolbar opens: every story with its pieces', () => {
    showStories(smallChange());

    expect(toolbarButton().getAttribute('aria-pressed')).toBe('false');

    press(toolbarButton());

    expect(toolbarButton().getAttribute('aria-pressed')).toBe('true');
    expect(textOf(title())).toBe('Reading order');
    expect(textOf(panel())).toContain('Pick a piece here, or a card on the map, to read its code.');
    expect(itemsOf(partNamed('Story 1'))).toEqual([
      'pay function, changed +2 −1 2 lines added, 1 removed',
      'log function, added +3 −0 3 lines added',
      'tick function, changed +1 −1 1 line added, 1 removed',
    ]);
    expect(itemsOf(partNamed('Story 2'))).toEqual([
      'refund function, changed +1 −1 1 line added, 1 removed',
      'fee function, removed +0 −1 1 line removed',
    ]);

    press(toolbarButton());

    expect(isOpen()).toBe(false);
  });

  it('opens a piece, and is one press away from any code', () => {
    showStories(smallChange());
    press(toolbarButton());
    press(inPanel(/^log/));

    expect(textOf(title())).toBe('log');
    expect(within(panel()).queryByRole('button', { name: /^Back/ })).toBeNull();

    press(inPanel('Reading order'));

    expect(textOf(title())).toBe('Reading order');
    expect(markedCards()).toEqual([]);
  });

  it('is followed by the arrows, from story to story and round at both ends, and the map goes along', () => {
    showStories(smallChange());
    press(stopNamed('Story 2: refund'));
    openCard(/^log,/);

    expect(openedBy(nextInPanel, 3)).toEqual(['now', 'tick', 'refund']);
    expect(within(panel()).queryByRole('button', { name: /^Back/ })).toBeNull();
    expect(markedCards()).toEqual(['refund']);
    expect(openedBy(nextInPanel, 2)).toEqual(['fee', 'pay']);
    expect(openedBy(previousInPanel, 6)).toEqual(['fee', 'refund', 'tick', 'now', 'log', 'pay']);
  });

  it('keeps the card of the open code in sight, at the zoom the map has', () => {
    const names = ['a', 'b', 'c', 'd'];
    const [first = modified(other), ...rest] = names.map((name) =>
      modified(symbolAt('src/a.ts', name)),
    );
    const cardOf = (name: string): HTMLElement => stopNamed(new RegExp(`^${name}\\b`));
    const isInWindow = (name: string): boolean =>
      onScreen(cardOf(name)).every((edge) => edge >= 0 && edge <= 500);

    showStories(
      packageOf({
        stories: [story(first, ...rest.map((next, index) => fullStep(next, index + 1)))],
        edgeUses: rest.map(({ symbol }, index) => ({
          edge: call([first, ...rest][index]?.symbol ?? symbol, symbol),
          uses: [useAt(1)],
        })),
      }),
    );

    expect(names.filter(isInWindow)).toEqual(['a']);

    press(cardOf('b'));

    expect(isInWindow('b')).toBe(true);

    for (const [button, name] of [
      ['Next, without a mark', 'c'],
      ['Next, without a mark', 'd'],
      ['Previous', 'c'],
      ['Previous', 'b'],
      ['Previous', 'a'],
      ['b', 'b'],
      ['c', 'c'],
      ['d', 'd'],
      ['Back to c', 'c'],
      ['Back to b', 'b'],
      ['Back to a', 'a'],
    ] as const) {
      press(inPanel(button));

      expect([button, isInWindow(name)]).toEqual([button, true]);
    }

    expect(viewNow().zoom).toBe(1);
  });

  it('doesn’t zoom the map, also when the keyboard is used on a small one', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    while (viewNow().zoom >= 0.6) {
      press(tool('Zoom', 'Zoom out'));
    }

    const { zoom } = viewNow();

    tabTo(nextInPanel());
    press(nextInPanel());

    expect(textOf(title())).toBe('log');
    expect(viewNow().zoom).toBe(zoom);
    expect(document.activeElement).toBe(nextInPanel());
  });

  it('goes on from unchanged code to the cards beside it', () => {
    showStories(smallChange());
    openCard(/^tick,/);
    openCard(/^now, unchanged/);

    expect(openedBy(previousInPanel, 1)).toEqual(['log']);
    expect(openedBy(nextInPanel, 2)).toEqual(['now', 'tick']);
  });
});

describe('code panel: its head', () => {
  const buttonsWithIcon = (): HTMLElement[] =>
    within(panel())
      .getAllByRole('button')
      .filter((button) => textOf(button) === '' && button.querySelector('[data-icon]') !== null);

  const wayBack = (): HTMLElement => inPanel(/^Back to (?!the map)/u);
  const order = (): HTMLElement => inPanel('Reading order');
  const tooltip = (): string =>
    textOf(found(document.querySelector(SHARED_PARTS.tooltip) ?? undefined));

  it('has the name, what it is and where, the check box, and four buttons with an icon', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(textOf(panel())).toMatch(
      /pay src\/pay\.ts:3, story 1 function, changed, 2 lines added, 1 removed Reviewed/u,
    );
    expect(inPanel('Reviewed').getAttribute('aria-pressed')).toBe('false');
    expect(buttonsWithIcon().map(nameOfButton)).toEqual(
      expect.arrayContaining([
        'Open in editor: src/pay.ts:3',
        'Reading order',
        'Full screen',
        'Close',
      ]),
    );
  });

  it('has the way back as an arrow with the name, which says in full where it goes', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(within(panel()).queryByRole('button', { name: /^Back to/u })).toBeNull();

    press(inPanel('main'));

    expect([textOf(wayBack()), nameOfButton(wayBack())]).toEqual(['pay', 'Back to pay']);
    expect(wayBack().querySelector('[data-icon="wayBack"]')).not.toBeNull();
  });

  it('has the button for the reading order on while that is open, and only then', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(order().getAttribute('aria-pressed')).toBe('false');

    press(order());

    expect(textOf(title())).toBe('Reading order');
    expect(order().getAttribute('aria-pressed')).toBe('true');

    press(order());

    expect(textOf(title())).toBe('Reading order');

    press(nextInPanel());

    expect(order().getAttribute('aria-pressed')).toBe('false');
  });

  it('says beside each button with only an icon what it does, for the keyboard', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(buttonsWithIcon().length).toBeGreaterThan(6);

    for (const button of buttonsWithIcon()) {
      tabTo(button);

      expect(tooltip()).toContain(nameOfButton(button));
    }

    tabTo(title());

    expect(document.querySelector(SHARED_PARTS.tooltip)).toBeNull();
  });

  it('says why code can’t be opened in the editor, and how long a mark lasts', () => {
    showStories(smallChange());
    openCard(/^fee,/);
    tabTo(inPanel('Open in editor'));

    expect(tooltip()).toBe(
      'Open in editor. The new version doesn’t have this code, so there is nothing to open.',
    );

    tabTo(inPanel('Reviewed'));

    expect(tooltip()).toBe('Marks last until this page is closed or loaded again.');
  });
});

describe('code panel: the bar at its bottom', () => {
  const panelBar = (): Element => found(panel().querySelector(SHARED_PARTS.panelBar) ?? undefined);

  it('is the same one whatever opens, beside the map and in full screen, and never in what scrolls', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    const atFirst = panelBar();
    const openers = [
      () => inPanel('main'),
      () => inPanel('Reading order'),
      () => found(circleButtons()[0]),
      () => inPanel('Full screen'),
    ];

    for (const opener of openers) {
      press(opener());

      expect(panelBar()).toBe(atFirst);
      expect(textOf(panelBar())).toContain('5 left');
      expect(atFirst.parentElement).toBe(panel());
    }
  });

  it('comes before the code for the keyboard', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    const code = within(panel()).getByRole('group', { name: 'Code and its links' });

    expect(panelBar().compareDocumentPosition(code) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });
});

describe('code panel: one column or two', () => {
  const columns = (): string[] =>
    within(within(panel()).getByRole('group', { name: 'Code' }))
      .getAllByRole('button', { pressed: true })
      .map(nameOfButton);

  it('is one beside the map, and two in full screen', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(columns()).toEqual(['One column']);

    press(inPanel('Full screen'));

    expect(columns()).toEqual(['Side by side']);

    press(inPanel('Back to the map'));

    expect(columns()).toEqual(['One column']);
  });

  it('stays as it was picked, in each of the two, for all code that opens later', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);
    press(inPanel('Side by side'));
    press(inPanel('Full screen'));
    press(inPanel('One column'));
    press(inPanel('main'));
    press(inPanel('Close'));
    openCard(/^refund$/);

    expect(columns()).toEqual(['Side by side']);

    press(inPanel('Full screen'));

    expect(columns()).toEqual(['One column']);
  });
});

describe('code panel: full screen', () => {
  const isMapThere = (): boolean => screen.queryByRole('application') !== null;

  it('leaves only the code, under the title of the section, and the focus on its button', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    const button = inPanel('Full screen');

    button.focus();
    press(button);

    const title = screen.getByRole('heading', { level: 1, name: 'Map of the change' });

    expect(textOf(screen.getByRole('main'))).toBe(`Map of the change${textOf(panel())}`);
    expect(title.getAttribute('aria-describedby')).toBeNull();
    expect(screen.queryByRole('separator')).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(nameOfButton(button)).toBe('Back to the map');
  });

  it('gives the map back where it was, with the same stories open', () => {
    showStories(smallChange());
    press(stopNamed('Story 2: refund'));
    press(tool('Zoom', 'Zoom out'));
    openCard(/^pay, Callers/);

    const before = [viewNow(), stopNames(), markedCards()];

    press(inPanel('Full screen'));
    press(inPanel('Back to the map'));

    expect([viewNow(), stopNames(), markedCards()]).toEqual(before);
    expect(textOf(panel())).toContain('pay src/pay.ts:3, story 1');
  });

  it('is left with Escape, which closes the panel only after that', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);
    press(inPanel('Full screen'));
    escape();

    expect([isOpen(), isMapThere()]).toEqual([true, true]);

    escape();

    expect([isOpen(), isMapThere()]).toEqual([false, true]);
  });

  it('is all that Escape ends for as long as the key is held', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);
    press(inPanel('Full screen'));
    escape();
    fireEvent.keyDown(title(), { key: 'Escape', repeat: true });

    expect([isOpen(), isMapThere()]).toEqual([true, true]);
  });

  it('ends when the panel closes: the focus goes to the card, or else to the button', () => {
    showStories(smallChange());

    for (const [open, focused] of [
      [
        () => {
          openCard(/^log,/);
        },
        () => stopNamed(/^log,/),
      ],
      [
        () => {
          press(toolbarButton());
        },
        toolbarButton,
      ],
    ] as const) {
      open();
      press(inPanel('Full screen'));
      press(inPanel('Close'));

      expect([isOpen(), isMapThere()]).toEqual([false, true]);
      expect(document.activeElement).toBe(focused());
    }
  });

  it('goes on through the change, and then the map is at the card of the open code', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);
    press(inPanel('Full screen'));
    press(nextInPanel());
    press(nextInPanel());
    press(nextInPanel());
    press(nextInPanel());

    expect(isMapThere()).toBe(false);

    press(inPanel('Back to the map'));

    expect(markedCards()).toEqual(['refund']);
    expect(onScreen(stopNamed('refund')).every((edge) => edge >= 0 && edge <= 500)).toBe(true);
  });
});

describe('code panel: its width', () => {
  const grip = (): HTMLElement =>
    screen.getByRole('separator', { name: 'Width of the code panel' });
  const width = (): number => Number(grip().getAttribute('aria-valuenow'));

  /** The map and the panel are 900 pixels wide together, and the grip is where it says. */
  const layOut = (): void => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const right = this === grip() ? 900 - 9 * width() : 900;

      return new DOMRect(0, 0, right, 600);
    });
  };

  it('changes with the arrow keys, Home and End, on the grip between the map and the panel', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);
    layOut();

    expect([
      grip().getAttribute('aria-valuemin'),
      width(),
      grip().getAttribute('aria-valuemax'),
    ]).toEqual(['25', 40, '75']);
    expect([grip().tabIndex, grip().getAttribute('aria-orientation')]).toEqual([0, 'vertical']);

    for (const [key, expected] of [
      ['ArrowLeft', 44],
      ['ArrowLeft', 48],
      ['ArrowRight', 44],
      ['Home', 25],
      ['ArrowRight', 25],
      ['End', 75],
      ['ArrowLeft', 75],
      ['ArrowRight', 71],
    ] as const) {
      const isLeftToTheBrowser = fireEvent.keyDown(grip(), { key });

      expect([key, width(), isLeftToTheBrowser]).toEqual([key, expected, false]);
    }

    for (const other of [
      { key: 'ArrowUp' },
      { key: 'ArrowLeft', altKey: true },
      { key: 'ArrowLeft', ctrlKey: true },
      { key: 'ArrowLeft', metaKey: true },
    ]) {
      expect(fireEvent.keyDown(grip(), other)).toBe(true);
    }

    expect(width()).toBe(71);
  });

  it('is the same after full screen, and for the next code after closing', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);
    layOut();
    fireEvent.keyDown(grip(), { key: 'ArrowLeft' });
    press(inPanel('Full screen'));
    press(inPanel('Back to the map'));

    expect(width()).toBe(44);

    press(inPanel('Close'));

    expect(screen.queryByRole('separator')).toBeNull();

    openCard(/^log,/);

    expect(width()).toBe(44);
  });
});

describe('code panel: the focus', () => {
  it('goes to the name of the code that opens, whatever opens it', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    expect(document.activeElement).toBe(title());

    press(nextInPanel());

    for (const name of ['now', 'Back to log', 'Reading order'] as const) {
      const button = inPanel(name);

      button.focus();
      press(button);

      expect(document.activeElement).toBe(title());
    }
  });

  it('stays where it is for all that opens no other code', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    const whole = inPanel('Whole file');

    whole.focus();
    press(whole);

    expect(document.activeElement).toBe(whole);

    fireEvent.keyDown(whole, { key: 'a' });

    expect(isOpen()).toBe(true);
    expect(document.activeElement).toBe(whole);
  });

  it('goes back to the card when the panel closes, by its button or by Escape, at the same zoom', () => {
    showStories(smallChange());

    while (viewNow().zoom >= 0.6) {
      press(tool('Zoom', 'Zoom out'));
    }

    const { zoom } = viewNow();

    for (const close of [
      escape,
      () => {
        press(inPanel('Close'));
      },
    ]) {
      openCard(/^log,/);
      tabTo(inPanel('Close'));
      close();

      expect(isOpen()).toBe(false);
      expect(document.activeElement).toBe(stopNamed(/^log,/));
      expect(viewNow().zoom).toBe(zoom);
    }
  });

  it('goes to the title of the story when that was closed in the meantime', () => {
    showStories(smallChange());
    openCard(/^log,/);
    press(stopNamed('Story 1: pay'));
    escape();

    expect(document.activeElement).toBe(stopNamed('Story 1: pay'));
  });

  it('goes to the button in the toolbar after code without a card, and after the reading order', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);
    press(inPanel('main'));
    escape();

    expect(document.activeElement).toBe(toolbarButton());

    press(toolbarButton());

    expect(document.activeElement).toBe(title());

    escape();

    expect(document.activeElement).toBe(toolbarButton());
  });

  it('stays on the button in the toolbar when that closes the panel', () => {
    showStories(smallChange());
    openCard(/^log,/);
    toolbarButton().focus();
    press(toolbarButton());

    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(toolbarButton());
  });

  it('can be on the code itself, which the arrow keys then scroll', () => {
    showStories(smallChange());
    openCard(/^pay, Callers/);

    const box = within(panel()).getByRole('group', { name: 'Code and its links' });

    expect(box.tabIndex).toBe(0);
    expect(box.contains(within(panel()).getByRole('table'))).toBe(true);
  });
});
