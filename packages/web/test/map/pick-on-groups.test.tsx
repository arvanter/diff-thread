import { FrontierReason, type ReviewPackage } from '@diffthread/core/types';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { groupLayouts } from '../../src/map/boxes/group-layout.js';
import {
  pickOnGroups,
  type PickOnGroups,
  type PickSources,
} from '../../src/map/boxes/pick-on-groups.js';
import { CardMode } from '../../src/map/card-text.js';
import { wordsOnLines } from '../../src/map/pick/line-words.js';
import { cardLinks } from '../../src/model/card-links.js';
import { fileGroups, groupSpots } from '../../src/model/file-groups.js';
import { groupLinks } from '../../src/model/group-links.js';
import { PickedKind, pickedCode, type PickedPieces } from '../../src/model/paths.js';
import { codeReach, isDirect } from '../../src/model/reach.js';
import { nameInWords } from '../../src/text/code-words.js';
import { aroundAPick } from '../helpers/around-a-pick.js';
import { changeInFolders } from '../helpers/change-in-folders.js';
import { everyKind } from '../helpers/every-kind.js';
import { found } from '../helpers/found.js';
import { linkedFiles } from '../helpers/linked-files.js';
import { codeAt } from '../helpers/made-up-change.js';
import { mapByFolderChange } from '../helpers/map-by-folder-change.js';
import {
  circleButtons,
  inPanel,
  isOpen,
  movingMap,
  onScreen,
  panel,
  pathButton,
  press,
  showMap,
  status,
  stopNamed,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';

vi.mock('../../src/map/pick/line-words.js', { spy: true });

const { boxTitle, file, glow, group, layerOfLines, lineEnd, lineOfBoxes, wordsOnLine } =
  SHARED_PARTS;

const HOW_TO_PICK = 'Pick a box or a file to see what uses it, and what it uses.';

const byGroup = (): HTMLElement => tool('Group', 'Boxes of files');
const byFolder = (): HTMLElement => tool('Group', 'By folder');

function showGroups(reviewPackage: ReviewPackage): void {
  showMap(reviewPackage);
  press(byGroup());
}

const labelOf = (element: Element): string => element.getAttribute('aria-label') ?? '';
const all = (selector: string): HTMLElement[] => [
  ...movingMap().querySelectorAll<HTMLElement>(selector),
];

const only = (selector: string): HTMLElement => {
  const [found, ...more] = all(selector);

  if (found === undefined || more.length > 0) {
    throw new Error(`${String(all(selector).length)} of ${selector}`);
  }

  return found;
};

const boxNamed = (code: string): HTMLElement => stopNamed(new RegExp(`^Group ${code}, `, 'u'));
const fileNamed = (name: string): HTMLElement => stopNamed(new RegExp(`^src/${name}\\.ts, `, 'u'));
const boxAround = (name: string): Element => fileNamed(name).closest(group) ?? document.body;
const titleAround = (name: string): Element =>
  boxAround(name).querySelector(boxTitle) ?? document.body;

/** What a screen reader hears of its state, after what it is. */
const stateOf = (element: Element): string =>
  /(?:, )((?:picked|end of|incoming|outgoing|both ways).*)$/u.exec(labelOf(element))?.[1] ?? '';

const PLAIN_LOOK = { isPicked: 'false', isDimmed: 'false', lit: undefined };
const lookOf = ({ dataset }: HTMLElement): Record<string, string | undefined> => ({
  isPicked: dataset.isPicked,
  isDimmed: dataset.isDimmed,
  lit: dataset.lit,
});

/** Whether nothing on the map says that something is picked. */
function isPlain(): boolean {
  const looks = [...all(group), ...all(file)].map(lookOf);

  return (
    looks.every((look) => JSON.stringify(look) === JSON.stringify(PLAIN_LOOK)) &&
    all(glow).length === 0 &&
    all(wordsOnLine).length === 0 &&
    all(`${lineOfBoxes}:is([data-lit], [data-is-dimmed="true"], [data-is-picked="true"])`)
      .length === 0
  );
}

const placesOf = (): string[] => [...all(group), ...all(file)].map(({ style }) => style.cssText);
const picked = (): string[] => all(`${file}[data-is-picked="true"]`).map(labelOf);
const ends = (): string[] =>
  all(`${file}[data-is-end="true"]`).map((each) => labelOf(each).split(', ')[0] ?? '');

const title = (): string => textOf(within(panel()).getByRole('heading', { level: 2 }));
const clear = (): HTMLElement => screen.getByRole('button', { name: 'Clear' });
const hasClear = (): boolean => screen.queryByRole('button', { name: 'Clear' }) !== null;

const escape = (): void => {
  fireEvent.keyDown(movingMap(), { key: 'Escape' });
};

const pressGround = (): void => {
  press(document.querySelector<HTMLElement>('.react-flow__pane') ?? document.body);
};

const linesIn = (strength: string): HTMLElement[] =>
  all(`${layerOfLines}[data-strength="${strength}"] > ${lineOfBoxes}`);

const legend = (): HTMLElement => screen.getByRole('region', { name: 'What the marks mean' });
const marks = (): string[] => within(legend()).getAllByRole('listitem').map(textOf);

beforeEach(() => {
  vi.mocked(wordsOnLines).mockClear();
});

afterEach(cleanup);

describe('a press on the name of a box', () => {
  it('picks the box, opens no code, and moves nothing', () => {
    showGroups(aroundAPick());

    const before = [placesOf(), viewNow()];

    press(boxNamed('p1'));

    expect(status()).toMatch(/^p1: used by /u);
    expect(isOpen()).toBe(false);
    expect([placesOf(), viewNow()]).toEqual(before);
    expect(stateOf(titleAround('p'))).toBe('picked');
    expect(only(glow).dataset.around).toBe('box');
    expect(only(glow).closest(group)).toBeNull();
  });

  it('leaves its files plain', () => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    expect(lookOf(fileNamed('p'))).toEqual(PLAIN_LOOK);
  });

  it('changes nothing when the box is picked already', () => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    const before = movingMap().innerHTML;

    press(boxNamed('p1'));

    expect(movingMap().innerHTML).toBe(before);
    expect(wordsOnLines).toHaveBeenCalledTimes(1);
  });

  it('leaves the code open that was', () => {
    showGroups(aroundAPick());
    press(fileNamed('u'));
    press(boxNamed('p1'));

    expect(title()).toBe('u1');
    expect(status()).toMatch(/^p1: /u);
  });
});

describe('a press on a file', () => {
  it('opens the code of its first card and picks the file, in one step', () => {
    showGroups(aroundAPick());
    press(fileNamed('p'));

    expect(title()).toBe('p1');
    expect(status()).toMatch(/^p\.ts: used by /u);
    expect(picked()).toEqual(['src/p.ts, 3 cards, picked']);
    expect(only(glow).dataset.around).toBe('card');
    expect(only(glow).closest(group)).toBe(boxAround('p'));
    expect(boxAround('p').getAttribute('data-is-around')).toBe('true');
    expect(wordsOnLines).toHaveBeenCalledTimes(1);
  });

  it('works nothing out again when the file is picked already', () => {
    showGroups(aroundAPick());
    press(fileNamed('p'));
    press(fileNamed('p'));

    expect(picked()).toEqual(['src/p.ts, 3 cards, picked']);
    expect(wordsOnLines).toHaveBeenCalledTimes(1);
  });

  it('makes the code the pick when the reviewer goes on in the panel', () => {
    showGroups(aroundAPick());
    press(fileNamed('p'));
    press(inPanel(/^Next: /));

    expect(title()).toBe('p2');
    expect(status()).toMatch(/^p2: used by /u);
    expect(picked()).toEqual(['src/p.ts, 3 cards, picked']);
  });
});

describe('what the code panel leads to', () => {
  it('is a link between two boxes, with its line and the two files at its ends', () => {
    showGroups(linkedFiles(['a', 'b', 'c'], 'a/a1 > b/b1', 'b/b1 > c/c1'));
    press(fileNamed('a'));
    press(inPanel('line 3: a1 uses b1'));

    expect(status()).toBe('a1 uses b1');
    expect(ends()).toEqual(['src/a.ts', 'src/b.ts']);
    expect(all(`${lineOfBoxes}[data-is-picked="true"]`)).toHaveLength(1);
    expect(all(`${lineOfBoxes}[data-is-dimmed="true"]`)).toHaveLength(1);
    expect(lookOf(fileNamed('c')).isDimmed).toBe('true');
    expect(all(`${glow}, ${wordsOnLine}, ${lineEnd}`)).toEqual([]);

    press(inPanel(/^Back/u));

    expect(status()).toMatch(/^a1: /u);
    expect(picked()).toHaveLength(1);
  });

  it('is a link inside one file, which has no line', () => {
    showGroups(linkedFiles(['a', 'b'], 'a/a1 > b/b1'));
    press(fileNamed('a'));
    press(inPanel('line 3: a1 uses a2'));

    expect(status()).toBe('a1 uses a2');
    expect(ends()).toEqual(['src/a.ts']);
    expect(all(`${lineOfBoxes}[data-is-picked="true"]`)).toEqual([]);
  });
});

describe('letting go of a pick', () => {
  it.each([
    { how: 'with Escape', letGo: escape },
    { how: 'with a press on the ground', letGo: pressGround },
    {
      how: 'with “Clear”, which leads to the map',
      letGo: () => {
        press(clear());
        expect(document.activeElement).toBe(movingMap());
      },
    },
  ])('works $how', ({ letGo }) => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    expect(isPlain()).toBe(false);

    letGo();

    expect(isPlain()).toBe(true);
    expect(status()).toBe('');
    expect(hasClear()).toBe(false);
    expect(textOf(screen.getByRole('main'))).toContain(HOW_TO_PICK);
  });
});

describe('a pick and the other maps', () => {
  it('stays when the reviewer goes there and comes back', () => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    const before = [status(), picked(), all(glow).length];

    press(byFolder());
    press(byGroup());

    expect([status(), picked(), all(glow).length]).toEqual(before);
  });

  it('is shown here as its file when it is a card that was picked there', () => {
    showMap(aroundAPick());
    press(tool('Stories', 'Open all'));
    press(stopNamed(/^p2, /u));
    press(byGroup());

    expect(status()).toMatch(/^p2: used by /u);
    expect(picked()).toEqual(['src/p.ts, 3 cards, picked']);
  });

  const pressFirst = (selector: string): void => {
    press(movingMap().querySelector<HTMLElement>(selector) ?? document.body);
  };

  it.each([
    {
      what: 'a story',
      pickIt: () => {
        press(pathButton(1));
      },
    },
    {
      what: 'a circle',
      pickIt: () => {
        press(circleButtons()[0] ?? document.body);
      },
    },
    {
      what: 'the links between two folders',
      pickIt: () => {
        press(byFolder());
        pressFirst(SHARED_PARTS.folderLink);
      },
    },
  ])('shows nothing of $what here, and leaves it picked there', ({ pickIt }) => {
    showMap(changeInFolders());
    pickIt();

    const before = status();
    const isByFolder = byFolder().getAttribute('aria-pressed') === 'true';
    const goBack = isByFolder ? byFolder : byGroup;

    expect(before).not.toBe('');

    press(byGroup());

    expect(isPlain()).toBe(true);
    expect(status()).toBe('');

    escape();
    press(goBack());

    expect(status()).toBe(before);
  });
});

describe('a pick from “Compact” to “Detailed”', () => {
  it('stays, at its place in the window', () => {
    showGroups(aroundAPick());
    press(boxNamed('o1'));

    const [left, top] = onScreen(boxNamed('o1'));
    const said = status();

    press(tool('Cards', 'Detailed'));

    expect(onScreen(boxNamed('o1')).slice(0, 2)).toEqual([left, top]);
    expect(status()).toBe(said);

    press(tool('Cards', 'Compact'));

    expect(onScreen(boxNamed('o1')).slice(0, 2)).toEqual([left, top]);
  });

  it('stays out of sight when it was', () => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    for (let times = 0; times < 20; times += 1) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });
    }

    const [, , right = NaN] = onScreen(boxNamed('p1'));

    expect(right).toBeLessThan(0);

    press(tool('Cards', 'Detailed'));

    expect(onScreen(boxNamed('p1'))[2]).toBeLessThan(0);
  });
});

describe('what is linked with a pick', () => {
  beforeEach(() => {
    showGroups(aroundAPick());
    press(fileNamed('p'));
  });

  it.each([
    { name: 'u', says: 'incoming, 1 step away' },
    { name: 'o', says: 'outgoing, 1 step away' },
    { name: 'b', says: 'both ways, 1 step away' },
    { name: 't', says: 'outgoing, 1 step away' },
    { name: 'w', says: 'incoming, further on, 2 steps away' },
    { name: 'd', says: 'outgoing, further on, 2 steps away' },
  ])('says so in its name: $name', ({ name, says }) => {
    expect(stateOf(fileNamed(name))).toBe(says);
    expect(stateOf(titleAround(name))).toBe(says.replace('further on', '3 further on'));
    expect(fileNamed(name).querySelectorAll(lineEnd).length).toBeGreaterThan(0);
  });

  it.each(['z', 'n'])('is not all that is there: %s is dimmed', (name) => {
    expect(stateOf(fileNamed(name))).toBe('');
    expect(lookOf(fileNamed(name)).isDimmed).toBe('true');
    expect(boxAround(name).getAttribute('data-is-dimmed')).toBe('true');
    expect(fileNamed(name).querySelectorAll(lineEnd)).toHaveLength(0);
  });

  it('makes a box say how much of it is further on, when nothing in it is direct', () => {
    expect(textOf(boxAround('w'))).toContain('3 further on');
    expect(textOf(boxAround('u'))).toContain('3 cards');
  });

  it('has lines of three strengths, each in its layer', () => {
    const looksIn = (strength: string): (string | undefined)[] =>
      linesIn(strength)
        .map(({ dataset }) => dataset.lit)
        .sort();

    expect(looksIn('full')).toEqual(['both', 'in', 'out', 'out']);
    expect(looksIn('further')).toEqual(['in', 'out']);
    expect(looksIn('faint')).toEqual([undefined]);
    expect(linesIn('faint').map(({ dataset }) => dataset.isDimmed)).toEqual(['true']);
  });

  it('still shows which line only the old code had, and which runs through unchanged code', () => {
    const lit = linesIn('full').map(({ dataset }) => [
      dataset.lit,
      dataset.oldUse,
      dataset.isThrough,
    ]);

    expect(lit).toContainEqual(['out', 'true', 'false']);
    expect(lit).toContainEqual(['out', 'false', 'true']);
  });

  it('has words on each line that is lit in full, with the pieces at its other end', () => {
    expect(
      all(wordsOnLine)
        .map((words) => [...words.children].map(textOf))
        .sort(),
    ).toEqual([['1 uses it'], ['2 use it', 'it uses 3'], ['it uses 1'], ['it uses 1']]);
  });
});

describe('the layers of the map', () => {
  const isBefore = (one: Element, other: Element): boolean =>
    (one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  it('are from the bottom: the glow of a box, the lines, the boxes, and the words', () => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    const order = [
      only(glow),
      ...['faint', 'further', 'full'].map((strength) =>
        only(`${layerOfLines}[data-strength="${strength}"]`),
      ),
      ...all(group),
      ...all(wordsOnLine),
    ];

    expect(order.length).toBeGreaterThan(8);
    expect(order.slice(1).every((each, index) => isBefore(order[index] ?? each, each))).toBe(true);
  });

  it('have the glow of a file under the files of its box', () => {
    showGroups(aroundAPick());
    press(fileNamed('p'));

    expect(isBefore(only(glow), fileNamed('p'))).toBe(true);
  });
});

describe('a pick without a card', () => {
  it('lights what is beside it, without a glow and without a line in full', () => {
    showGroups(linkedFiles(['a', 'b'], 'a/a1 > x/x', 'x/x > b/b1'));
    press(fileNamed('a'));
    press(inPanel(/^x\b/u));
    press(inPanel(/^b1\b/u));
    press(inPanel(/^Back/u));

    while (!status().startsWith('x: ')) {
      press(inPanel(/^x\b/u));
    }

    expect(status()).toContain('It has no card on the map');
    expect([stateOf(fileNamed('a')), stateOf(fileNamed('b'))]).toEqual([
      'incoming, 1 step away',
      'outgoing, 1 step away',
    ]);
    expect(picked()).toEqual([]);
    expect(all(glow)).toEqual([]);
    expect(linesIn('full')).toEqual([]);
    expect(linesIn('faint')).toHaveLength(1);
  });
});

describe('the bar above a pick', () => {
  it('names a box and a file, and says how much is linked with them', () => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    expect(status()).toBe(
      'p1: used by 3, uses at least 5. At least 11 more further on, softer. The rest is faint',
    );

    press(fileNamed('n'));

    expect(status()).toBe('n.ts: no link found. The rest is faint');
  });

  it('says how to pick before anything is, and then no more', () => {
    showGroups(aroundAPick());

    const page = (): string => textOf(screen.getByRole('main'));

    expect(page()).toContain(HOW_TO_PICK);
    expect(hasClear()).toBe(false);

    press(boxNamed('p1'));

    expect(page()).not.toContain(HOW_TO_PICK);
  });

  it('is one message for a screen reader, without the button', () => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    expect(screen.getByRole('status').contains(clear())).toBe(false);
  });

  it('says “at least” where a use couldn’t be followed', () => {
    showGroups(everyKind());
    press(stopNamed(/orders-after-delivery\.page\.ts, /u));

    expect(status()).toMatch(/: used by at least 2, uses at least 2\. /u);
  });

  it('says “at least” where loading stopped', () => {
    const change = linkedFiles(['a', 'b'], 'a/a1 > b/b1');
    const { context } = change.walkthrough;

    showGroups({
      ...change,
      walkthrough: {
        ...change.walkthrough,
        context: {
          ...context,
          frontier: [
            {
              symbol: codeAt('b/b1'),
              reasons: [FrontierReason.callerCap],
              line: 1,
              hiddenCallers: 2,
            },
          ],
        },
      },
    });
    press(fileNamed('b'));

    expect(status()).toMatch(/^b\.ts: used by at least 1, /u);
  });
});

describe('a pick in the change that brought the map by folder', () => {
  const { codes, connections } = mapByFolderChange();
  const cardsLinked = cardLinks(codes, connections);
  const groups = fileGroups(codes, cardsLinked);
  const links = groupLinks(groups, cardsLinked);
  const layout = groupLayouts({ groups, links })(CardMode.compact);
  const sources: PickSources = {
    trees: [],
    groupedFiles: { groups, links, spotOf: groupSpots(groups) },
    reachOf: codeReach(codes, connections),
    details: { notesOn: () => ({ facts: [], gaps: [] }), connection: () => undefined },
  };
  const box = found(
    groups.find(({ namedAfter }) => namedAfter?.node.code.symbol.qualifiedName === 'Folder'),
  );
  const folders = found(box.files.find(({ path }) => path.endsWith('/folders.ts')));

  const plain = (part: PickOnGroups['label'][number]): string => {
    if (typeof part === 'string') {
      return part;
    }

    return 'path' in part ? part.path : nameInWords(part);
  };

  const cases: { what: string; picked: PickedPieces; label: string; lit: number[] }[] = [
    {
      what: 'the box “Folder”',
      picked: { kind: PickedKind.group, group: box },
      label: 'Folder: used by at least 38, uses at least 19',
      lit: [55, 106],
    },
    {
      what: 'its file “folders.ts”',
      picked: { kind: PickedKind.file, file: folders },
      label: 'model/folders.ts: used by 42, uses at least 2',
      lit: [44, 96],
    },
  ];

  it.each(cases)('lights as many pieces as the design says: $what', ({ picked, label, lit }) => {
    const shown = found(pickOnGroups(sources, layout, picked));
    const reached = sources.reachOf(pickedCode(picked)).reached;
    const litFiles = groups.flatMap((group) =>
      group.files.filter((file) => shown.looksOf(group).lookOfFile(file).state === 'lit'),
    );
    const inLitFiles = reached.filter(({ card }) =>
      litFiles.some(({ cards }) => cards.includes(card)),
    );
    const direct = inLitFiles.filter(isDirect).length;

    expect([direct, inLitFiles.length - direct]).toEqual(lit);
    expect(shown.label.map(plain).join('')).toBe(label);
    expect(shown.after).toBe(
      `At least ${String(lit[1])} more further on, softer. The rest is faint`,
    );
  });
});

describe('the legend beside a pick', () => {
  const OF_A_PICK = [
    'Uses it',
    'It uses',
    'Both ways',
    'Further on, in the same colors',
    'The rest: no link with it was found',
  ];
  const LINE = 'The line that is picked';
  const ENDS = 'The boxes and files with the code of its links';

  it('explains the colors and strengths only while something is picked', () => {
    showGroups(aroundAPick());

    const before = marks();

    expect(before.filter((mark) => [...OF_A_PICK, LINE, ENDS].includes(mark))).toEqual([]);

    press(boxNamed('p1'));

    expect(marks()).toEqual([...OF_A_PICK, ...before]);
    expect(textOf(legend())).toContain(
      'The numbers on the lines count the pieces of code with a link that was found. “It” is what is picked.',
    );
    expect(textOf(legend())).toContain(
      'On a file, a dot says that it uses the pick, and an arrowhead that the pick uses it.',
    );
  });

  it('explains a line and its ends for a link', () => {
    showGroups(linkedFiles(['a', 'b'], 'a/a1 > b/b1'));
    press(fileNamed('a'));
    press(inPanel('line 3: a1 uses b1'));

    expect(marks().slice(0, 2)).toEqual([LINE, ENDS]);
    expect(marks()).not.toContain('Uses it');
  });

  it('says how to pick and how to let go', () => {
    showGroups(aroundAPick());

    const help = document.getElementById(movingMap().getAttribute('aria-describedby') ?? '');

    expect(textOf(help ?? document.body)).toContain(
      'Pick a box by its name, or a file, to see what uses it and what it uses. Escape, or a press beside the boxes, lets go.',
    );
  });
});
