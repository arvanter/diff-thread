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
import { MapKind, pick } from '../../src/map/map-state.js';
import { nextWider, widthFor } from '../../src/map/boxes/line-shape.js';
import { wordsOnLines } from '../../src/map/pick/line-words.js';
import { cardLinks } from '../../src/model/card-links.js';
import { fileGroups, groupSpots } from '../../src/model/file-groups.js';
import { groupLinks } from '../../src/model/group-links.js';
import { PickedKind, pickedCode, type PickedPieces } from '../../src/model/paths.js';
import { codeReach, isDirect } from '../../src/model/reach.js';
import { reviewOf } from '../../src/model/review.js';
import { nameInWords } from '../../src/text/code-words.js';
import { FrameState } from '../../src/ui/frame.js';
import { aroundAPick } from '../helpers/around-a-pick.js';
import { changeInFolders } from '../helpers/change-in-folders.js';
import { everyKind } from '../helpers/every-kind.js';
import { found } from '../helpers/found.js';
import { linkedFiles } from '../helpers/linked-files.js';
import { codeAt, linked } from '../helpers/made-up-change.js';
import { mapByFolderChange } from '../helpers/map-by-folder-change.js';
import {
  circleButtons,
  goToFiles,
  goToFolders,
  goToStories,
  inPanel,
  isOpen,
  mapNow,
  movingMap,
  nextInPanel,
  onScreen,
  panel,
  pathButton,
  press,
  showMap,
  showStories,
  status,
  stopNamed,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { fullStep, modified, packageOf, story, unchanged } from '../helpers/review-package.js';
import { changeMap } from '../helpers/section-page.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));
vi.mock('../../src/map/pick/line-words.js', { spy: true });

const { boxTitle, file, glow, group, layerOfLines, lineEnd, lineOfBoxes, wordsOnLine } =
  SHARED_PARTS;

const HOW_TO_PICK = 'Nothing selected';

function showGroups(reviewPackage: ReviewPackage): void {
  showMap(reviewPackage);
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

    expect(status()).toMatch(/^p1: referenced by /u);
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
    expect(status()).toMatch(/^p\.ts: referenced by /u);
    expect(picked()).toEqual(['src/p.ts, 3 cards, 0 of 3 reviewed, picked']);
    expect(only(glow).dataset.around).toBe('card');
    expect(only(glow).closest(group)).toBe(boxAround('p'));
    expect(boxAround('p').getAttribute('data-is-around')).toBe('true');
    expect(wordsOnLines).toHaveBeenCalledTimes(1);
  });

  it('moves nothing on the map', () => {
    showGroups(aroundAPick());

    const before = [placesOf(), viewNow()];

    press(fileNamed('p'));

    expect([placesOf(), viewNow()]).toEqual(before);
  });

  it('does nothing with the second press of a double click, as a press on the name of a box', () => {
    showGroups(aroundAPick());
    fireEvent.click(fileNamed('p'), { detail: 2 });
    fireEvent.click(boxNamed('p1'), { detail: 2 });

    expect(isOpen()).toBe(false);
    expect(isPlain()).toBe(true);
  });

  it('works nothing out again when the file is picked already', () => {
    showGroups(aroundAPick());
    press(fileNamed('p'));
    press(fileNamed('p'));

    expect(picked()).toEqual(['src/p.ts, 3 cards, 0 of 3 reviewed, picked']);
    expect(wordsOnLines).toHaveBeenCalledTimes(1);
  });

  it('makes the code the pick when the reviewer goes on in the panel', () => {
    showGroups(aroundAPick());
    press(fileNamed('p'));
    press(nextInPanel());

    expect(title()).toBe('p2');
    expect(status()).toMatch(/^p2: referenced by /u);
    expect(picked()).toEqual([]);
    expect(labelOf(fileNamed('p'))).toBe('src/p.ts, 3 cards, 0 of 3 reviewed, p2 picked');
  });
});

describe('a card that is picked in a closed box', () => {
  const pickSecondCard = (): void => {
    showGroups(aroundAPick());
    press(fileNamed('p'));
    press(nextInPanel());

    expect(status()).toMatch(/^p2: /u);
  };

  const squares = (): HTMLElement[] => [
    ...fileNamed('p').querySelectorAll<HTMLElement>(SHARED_PARTS.square),
  ];

  it('has the glow around its square, on its file, which has only a thin frame', () => {
    pickSecondCard();

    expect(squares().map(({ dataset }) => dataset.isPicked)).toEqual(['false', 'true', 'false']);
    expect(only(glow).dataset.around).toBe('square');
    expect(only(glow).closest(file)).toBe(fileNamed('p'));
    expect(fileNamed('p').dataset.isAround).toBe('true');
    expect(only(glow).style.cssText).toBe(squares()[1]?.style.cssText);
    expect(boxAround('p').getAttribute('data-is-around')).toBe('true');
  });

  it('has the glow under the squares and the name', () => {
    pickSecondCard();

    const drawn = only(glow);
    const name = within(fileNamed('p')).getByTitle('src/p.ts');

    for (const above of [name, ...squares()]) {
      expect(drawn.compareDocumentPosition(above) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    }
  });

  it('leaves the glow to the file when that is picked', () => {
    showGroups(aroundAPick());
    press(fileNamed('p'));

    expect(all(SHARED_PARTS.pickedSquare)).toEqual([]);
    expect(only(glow).dataset.around).toBe('card');
  });

  it('is on its card while the box is open, and on its square again when that closes', () => {
    pickSecondCard();

    const before = labelOf(fileNamed('p'));
    const index = all(group).findIndex((box) => box === boxAround('p'));

    const toggle = (): void => {
      press(all(SHARED_PARTS.roundButton)[index] ?? document.body);
    };

    toggle();

    expect(all(SHARED_PARTS.pickedSquare)).toEqual([]);
    expect(only(glow).dataset.around).toBe('card');
    expect(labelOf(only(`${SHARED_PARTS.cardInFile}[data-is-picked="true"]`))).toMatch(/^p2/u);

    toggle();

    expect(labelOf(fileNamed('p'))).toBe(before);
    expect(all(SHARED_PARTS.pickedSquare)).toHaveLength(1);
  });

  it('has its whole file picked when it is unchanged, because it has no square', () => {
    const [user, used] = [codeAt('a/one'), codeAt('b/kept')];

    const reviewPackage = packageOf({
      stories: [story(modified(user), { ...fullStep(modified(codeAt('b/two')), 1), via: [used] })],
      edgeUses: linked('a/one > b/kept', 'b/kept > b/two'),
      context: { symbols: [unchanged(used, 1)], edges: [], frontier: [] },
    });
    const { code } = found(
      reviewOf(reviewPackage).cards.find(({ node }) => node.code.symbol.qualifiedName === 'kept'),
    ).node;

    showGroups(reviewPackage);
    changeMap((state) => pick(state, { kind: PickedKind.code, code }));

    expect(picked()).toEqual(['src/b.ts, 2 cards, 0 of 1 reviewed, picked']);
    expect(all(SHARED_PARTS.pickedSquare)).toEqual([]);
  });
});

describe('what the code panel leads to', () => {
  it('is a link between two boxes, with its line and the two files at its ends', () => {
    showGroups(linkedFiles(['a', 'b', 'c'], 'a/a1 > b/b1', 'b/b1 > c/c1'));
    press(fileNamed('a'));
    press(inPanel('line 3: a1 references b1'));

    expect(status()).toBe('a1 references b1');
    expect(ends()).toEqual(['src/a.ts', 'src/b.ts']);
    expect(all(`${lineOfBoxes}[data-is-picked="true"]`)).toHaveLength(1);
    expect(all(`${lineOfBoxes}[data-is-dimmed="true"]`)).toHaveLength(1);
    expect(lookOf(fileNamed('c')).isDimmed).toBe('true');
    expect(all(`${glow}, ${wordsOnLine}, ${lineEnd}`)).toEqual([]);

    press(inPanel(/^Back/u));

    expect(status()).toMatch(/^a1: /u);
    expect(all(SHARED_PARTS.pickedSquare)).toHaveLength(1);
  });

  it('is a link inside one file, which has no line', () => {
    showGroups(linkedFiles(['a', 'b'], 'a/a1 > b/b1'));
    press(fileNamed('a'));
    press(inPanel('line 3: a1 references a2'));

    expect(status()).toBe('a1 references a2');
    expect(ends()).toEqual(['src/a.ts']);
    expect(all(`${lineOfBoxes}[data-is-picked="true"]`)).toEqual([]);
  });
});

describe('a link with an end that has no card', () => {
  it('says so in the bar, because no line stands for it', () => {
    showGroups(linkedFiles(['a', 'b'], 'a/a1 > x/x', 'x/x > b/b1'));
    press(fileNamed('a'));
    press(inPanel('line 3: a1 references x'));

    expect(status()).toBe('a1 references x. Only one end has a card on the map');
    expect(ends()).toEqual(['src/a.ts']);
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

    goToFolders();
    goToFiles();

    expect([status(), picked(), all(glow).length]).toEqual(before);
  });

  it('is shown here on its square when it is a card that was picked there', () => {
    showStories(aroundAPick());
    press(tool('Stories', 'Open all'));
    press(stopNamed(/^p2, /u));
    goToFiles();

    expect(status()).toMatch(/^p2: referenced by /u);
    expect(picked()).toEqual([]);
    expect(labelOf(fileNamed('p'))).toBe('src/p.ts, 3 cards, 0 of 3 reviewed, p2 picked');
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
        goToFolders();
        pressFirst(SHARED_PARTS.folderLink);
      },
    },
  ])('shows nothing of $what here, and leaves it picked there', ({ pickIt }) => {
    showStories(changeInFolders());
    pickIt();

    const before = status();
    const goBack = mapNow() === MapKind.folder ? goToFolders : goToStories;

    expect(before).not.toBe('');

    goToFiles();

    expect(isPlain()).toBe(true);
    expect(status()).toBe('');

    escape();
    goBack();

    expect(status()).toBe(before);
  });
});

describe('a pick from “Compact” to “Detailed”', () => {
  const fileOnScreen = (name: string): { left: number; top: number; bottom: number } => {
    const { x, y, zoom } = viewNow();
    const [box, inBox] = [boxAround(name) as HTMLElement, fileNamed(name)].map(({ style }) => ({
      left: parseFloat(style.left),
      top: parseFloat(style.top),
      height: parseFloat(style.height),
    }));
    const { left = NaN, top = NaN, height = NaN } = inBox ?? {};
    const start = y + ((box?.top ?? NaN) + top) * zoom;

    return {
      left: Math.round(x + ((box?.left ?? NaN) + left) * zoom),
      top: Math.round(start),
      bottom: Math.round(start + height * zoom),
    };
  };

  const zoomIn = (): void => {
    for (let times = 0; times < 20; times += 1) {
      fireEvent.keyDown(movingMap(), { key: '+' });
    }
  };

  it('keeps a file of a high box in sight when only its lower files are', () => {
    const names = ['c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

    showGroups(linkedFiles(['a', 'b', ...names], 'a/a1 > b/b1'));
    press(tool('Cards', 'Detailed'));
    press(stopNamed(/^Files on their own/u));
    zoomIn();

    const lowest = (): string =>
      names.reduce((low, name) => (fileOnScreen(name).top > fileOnScreen(low).top ? name : low));

    while (fileOnScreen(lowest()).left > 200) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });
    }

    while (fileOnScreen(lowest()).top > 80) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowDown' });
    }

    const inSight = names.filter((name) => fileOnScreen(name).top >= 0);
    const before = new Map(inSight.map((name) => [name, fileOnScreen(name)]));

    expect(onScreen(stopNamed(/^Files on their own/u))[1]).toBeLessThan(-200);

    press(tool('Cards', 'Compact'));

    const kept = inSight.filter(
      (name) =>
        fileOnScreen(name).top === before.get(name)?.top &&
        fileOnScreen(name).left === before.get(name)?.left,
    );

    expect(kept).not.toEqual([]);
  });

  it('keeps an end of a picked link at its place', () => {
    showGroups(linkedFiles(['a', 'b', 'c'], 'a/a1 > b/b1', 'b/b1 > c/c1'));
    press(fileNamed('a'));
    press(inPanel('line 3: a1 references b1'));

    const { left, top } = fileOnScreen('a');

    press(tool('Cards', 'Detailed'));

    expect(ends()).toEqual(['src/a.ts', 'src/b.ts']);
    expect(fileOnScreen('a')).toMatchObject({ left, top });
  });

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

  it('stays there when the name of its box is above the window and its files are in it', () => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    for (let times = 0; times < 20; times += 1) {
      fireEvent.keyDown(movingMap(), { key: '+' });
    }

    while ((onScreen(boxNamed('p1'))[0] ?? NaN) > 200) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });
    }

    while ((onScreen(boxNamed('p1'))[1] ?? NaN) > -80) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowDown' });
    }

    const [left, top, , bottom = NaN] = onScreen(boxNamed('p1'));

    expect(bottom).toBeGreaterThan(0);

    press(tool('Cards', 'Detailed'));

    expect(onScreen(boxNamed('p1')).slice(0, 2)).toEqual([left, top]);
  });

  it('stays there when the reviewer switches on another map', () => {
    showGroups(aroundAPick());
    press(boxNamed('o1'));

    const [left, top] = onScreen(boxNamed('o1'));

    goToFolders();
    press(tool('Cards', 'Detailed'));
    goToFiles();

    expect(onScreen(boxNamed('o1')).slice(0, 2)).toEqual([left, top]);
  });

  it('leaves what is in sight there when the pick is out of sight', () => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    while ((onScreen(boxNamed('p1'))[2] ?? NaN) >= 0) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });
    }

    const before = ['u', 'o', 'b', 't', 'w', 'd', 'z', 'n']
      .map((name) => ({ name, ...fileOnScreen(name) }))
      .filter(({ left }) => left >= 0);

    expect(before).not.toEqual([]);

    press(tool('Cards', 'Detailed'));

    expect(
      before.some(({ name, left, top }) => {
        const now = fileOnScreen(name);

        return now.left === left && now.top === top;
      }),
    ).toBe(true);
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
    ).toEqual([
      ['referenced by 1'],
      ['referenced by 2', 'references 3'],
      ['references 1'],
      ['references 1'],
    ]);
  });
});

describe('a line that is lit', () => {
  type Corner = readonly [number, number];

  /** The box that an arrowhead or a dot lies at. */
  const boxAt = ([x, y]: Corner): string => {
    const farFrom = ({ style }: HTMLElement): number => {
      const [left, top, width, height] = [style.left, style.top, style.width, style.height].map(
        Number.parseFloat,
      ) as [number, number, number, number];

      return Math.hypot(
        Math.max(left - x, 0, x - left - width),
        Math.max(top - y, 0, y - top - height),
      );
    };

    const nearest = all(group).reduce((one, other) =>
      farFrom(other) < farFrom(one) ? other : one,
    );

    return /^Group (\S+), /u.exec(labelOf(nearest))?.[1] ?? '';
  };

  const endsOf = (way: string): string[] =>
    [
      ...only(
        `${layerOfLines}[data-strength="full"] > ${lineOfBoxes}[data-lit="${way}"][data-is-through="false"]`,
      ).querySelectorAll('path:not(:first-child)'),
    ].map((end) =>
      boxAt(
        (/^M\s*([-\d.]+)[\s,]+([-\d.]+)/u.exec(end.getAttribute('d') ?? '') ?? [])
          .slice(1)
          .map(Number) as unknown as Corner,
      ),
    );

  const widthBeside = (): string | undefined =>
    only(
      `${lineOfBoxes}[data-lit]:is([data-lit="both"], [data-lit="out"]):not([data-old-use="true"]):not([data-is-through="true"]):not([data-is-further="true"])`,
    ).dataset.width;

  it('has its arrowhead at what is used, and its dot at what uses it', () => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    expect(endsOf('in')).toEqual(['p1', 'u1']);
  });

  it('is as thick as the links that take part say', () => {
    showGroups(aroundAPick());
    press(fileNamed('p'));

    expect(widthBeside()).toBe(nextWider(widthFor(5)));

    press(nextInPanel());
    press(nextInPanel());

    expect(status()).toMatch(/^p3: /u);
    expect(widthBeside()).toBe(nextWider(widthFor(1)));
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
      'p1: referenced by 3, references at least 5. At least 11 more further on, softer. The rest is faint',
    );

    press(fileNamed('n'));

    expect(status()).toBe('n.ts: no link found. The rest is faint');
  });

  it('says that nothing is picked, and then no more', () => {
    showGroups(aroundAPick());

    const page = (): string => textOf(screen.getByRole('main'));

    expect(page()).toContain(HOW_TO_PICK);
    expect(hasClear()).toBe(false);

    press(boxNamed('p1'));

    expect(page()).not.toContain(HOW_TO_PICK);
  });

  it('has the whole path of a file for the mouse, whose name is cut there', () => {
    const name = 'refund-notification-controller-factory.service';

    showGroups(linkedFiles([name, 'b'], `${name}/${name}1 > b/b1`));
    press(fileNamed(name));

    const shown = found(
      screen.getByRole('status').querySelector<HTMLElement>('[title]') ?? undefined,
    );

    expect(textOf(shown)).toContain('…');
    expect(shown.title).toBe(`src/${name}.ts`);
  });

  it('is one message for a screen reader, without the button', () => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    expect(screen.getByRole('status').contains(clear())).toBe(false);
  });

  it('says “at least” where a use couldn’t be followed', () => {
    showGroups(everyKind());
    press(stopNamed(/orders-after-delivery\.page\.ts, /u));

    expect(status()).toMatch(/: referenced by at least 2, references at least 2\. /u);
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

    expect(status()).toMatch(/^b\.ts: referenced by at least 1, /u);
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
      label: 'Folder: referenced by at least 38, references at least 19',
      lit: [55, 106],
    },
    {
      what: 'its file “folders.ts”',
      picked: { kind: PickedKind.file, file: folders },
      label: 'model/folders.ts: referenced by 42, references at least 2',
      lit: [44, 96],
    },
  ];

  it.each(cases)('lights as many pieces as the design says: $what', ({ picked, label, lit }) => {
    const shown = found(pickOnGroups(sources, layout, picked));
    const reached = sources.reachOf(pickedCode(picked)).reached;
    const litFiles = groups.flatMap((group) =>
      group.files.filter((file) => shown.looksOf(group).lookOfFile(file).state === FrameState.lit),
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
    'Referenced by',
    'References',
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

    expect(marks()).toEqual([...before, ...OF_A_PICK]);
    expect(textOf(legend())).toContain(
      'The numbers on the lines count the pieces of code with a link that was found. The words are about what is picked.',
    );
    expect(textOf(legend())).toContain(
      'On a file, a dot says that it references the pick, and an arrowhead that the pick references it.',
    );
  });

  it('explains a line and its ends for a link', () => {
    showGroups(linkedFiles(['a', 'b'], 'a/a1 > b/b1'));
    press(fileNamed('a'));
    press(inPanel('line 3: a1 references b1'));

    expect(marks().slice(-2)).toEqual([LINE, ENDS]);
    expect(marks()).not.toContain('Referenced by');
  });

  const samplesOf = (selector: string): string[] =>
    [...legend().querySelectorAll(selector)].map((each) =>
      textOf(each.closest('li') ?? document.body),
    );

  it('draws each with the color and the strength it has on the map', () => {
    showGroups(aroundAPick());
    press(boxNamed('p1'));

    const [uses, used, both, further, rest] = OF_A_PICK;

    expect(samplesOf('[data-lit="in"]')).toEqual([uses, further]);
    expect(samplesOf('[data-lit="out"]')).toEqual([used]);
    expect(samplesOf('[data-lit="both"]')).toEqual([both]);
    expect(samplesOf('[data-strength="further"]')).toEqual([further]);
    expect(samplesOf('[data-strength="faint"]')).toEqual([rest]);
  });

  it('explains only what is on the map', () => {
    showGroups(linkedFiles(['a', 'b'], 'a/a1 > b/b1'));
    press(fileNamed('a'));

    expect(marks().filter((mark) => OF_A_PICK.includes(mark))).toEqual(['References']);

    press(inPanel('line 3: a1 references a2'));

    expect(marks()).toContain(ENDS);
    expect(marks()).not.toContain(LINE);
  });

  it('draws the line and the ends of a link as they are on the map', () => {
    showGroups(linkedFiles(['a', 'b', 'c'], 'a/a1 > b/b1', 'b/b1 > c/c1'));
    press(fileNamed('a'));
    press(inPanel('line 3: a1 references b1'));

    expect(samplesOf('[data-is-picked="true"]')).toEqual([LINE]);
    expect(samplesOf('[data-is-end="true"]')).toEqual([ENDS]);
    expect(samplesOf('[data-strength="faint"]')).toEqual(['The rest']);
  });

  it('explains no ends of a link when neither is on the map', () => {
    showGroups(linkedFiles(['a', 'b'], 'a/a1 > x/x', 'x/x > y/y', 'y/y > b/b1'));
    press(fileNamed('a'));
    press(inPanel(/^x\b/u));
    press(inPanel(/references y$/u));

    expect(status()).toContain('Neither end has a card on the map');
    expect(marks()).not.toContain(ENDS);
  });

  it('explains a color that only a box has', () => {
    const names = ['p1', 'p2', 'p3', 'u1', 'u2', 'u3', 'd1', 'd2', 'd3'].map(
      (name) => `${name[0] ?? ''}/${name}`,
    );
    const both = ['a/a1', 'a/a2', 'a/a3', 'b/b1', 'b/b2', 'b/b3'];
    const [first = '', ...rest] = [...names, ...both];

    showGroups(
      packageOf({
        stories: [
          story(
            modified(codeAt(first)),
            ...rest.map((name) => fullStep(modified(codeAt(name)), 1)),
          ),
        ],
        edgeUses: linked(
          ...names.flatMap((from) =>
            names
              .filter((to) => to !== from && to.startsWith(from.slice(0, 2)))
              .map((to) => `${from} > ${to}`),
          ),
          ...['a/a2 > b/b2', 'b/b2 > a/a2', 'a/a3 > b/b3', 'b/b3 > a/a3', 'a/a2 > b/b3'],
          ...['a/a1 > u/u1', 'u/u1 > p/p1', 'p/p1 > d/d1', 'd/d1 > b/b1'],
        ),
      }),
    );
    press(fileNamed('p'));

    const waysOn = (selector: string): (string | undefined)[] =>
      all(selector).map(({ dataset }) => dataset.lit);

    expect(waysOn(group)).toContain('both');
    expect([...waysOn(file), ...waysOn(lineOfBoxes)]).not.toContain('both');
    expect(marks()).toContain('Both ways');
  });

  it('has no words about numbers and ends when nothing is linked with the pick', () => {
    showGroups(linkedFiles(['a', 'b', 'c'], 'a/a1 > b/b1'));
    press(fileNamed('c'));

    expect(textOf(legend())).not.toContain('The numbers on the lines');
    expect(textOf(legend())).not.toContain('On a file, a dot says');
  });

  it('draws what is further on with a color that is on the map', () => {
    showGroups(linkedFiles(['a', 'b', 'c'], 'a/a1 > b/b1', 'b/b1 > c/c1'));
    press(fileNamed('a'));

    expect(samplesOf('[data-lit="out"]')).toEqual(['References', 'Further on, in the same colors']);
    expect(samplesOf('[data-lit="in"]')).toEqual([]);
  });

  it('says that a faint line can run through code without a card', () => {
    showGroups(linkedFiles(['a', 'b'], 'a/a1 > x/x', 'x/x > b/b1'));
    press(fileNamed('a'));
    press(inPanel(/^x\b/u));

    expect(status()).toMatch(/^x: /u);
    expect(marks()).toContain(
      'The rest: no link with it was found, or a line only runs through it',
    );
  });

  it('says that no line is red then, where the old code had links', () => {
    const says = 'While something is picked no line is red.';

    showGroups(aroundAPick());

    const redSamples = (): string[] =>
      samplesOf('[data-old-use="true"][data-is-dimmed="false"]:not([data-lit])');

    expect(textOf(legend())).not.toContain(says);
    expect(redSamples()).toEqual(['Links that only the old code had']);

    press(boxNamed('p1'));

    expect(textOf(legend())).toContain(says);
    expect(redSamples()).toEqual([]);
    expect(textOf(legend())).toContain('A line is dashed or dotted only when all its links are.');
  });

  it('says when a line is without its words', () => {
    const says = 'Some lines are without theirs.';

    showGroups(aroundAPick());
    press(boxNamed('p1'));

    expect(textOf(legend())).not.toContain(says);

    vi.mocked(wordsOnLines).mockReturnValueOnce([undefined]);
    press(boxNamed('u1'));

    expect(textOf(legend())).toContain(says);
  });

  it('says how to pick and how to let go', () => {
    showGroups(aroundAPick());

    const help = document.getElementById(movingMap().getAttribute('aria-describedby') ?? '');

    expect(textOf(help ?? document.body)).toContain(
      'Pick a box by its name, or a file, to see what references it and what it references. Escape, or a press beside the boxes, lets go.',
    );
  });
});
