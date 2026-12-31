import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { endFurtherRight } from '../../src/map/drawn-map.js';
import { MapKind, elementIdOf } from '../../src/map/map-state.js';
import type { FileGroup, GroupFile } from '../../src/model/file-groups.js';
import { reviewOf, type Review } from '../../src/model/review.js';
import { standInForAnimations } from '../helpers/animations.js';
import { found } from '../helpers/found.js';
import { linksBetween } from '../helpers/linked.js';
import {
  inPanel,
  isOpen,
  movingMap,
  panel,
  press,
  pressableLines,
  status,
  tabTo,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { openOnly, showOpenBoxes } from '../helpers/open-boxes-page.js';
import { CLOSED, LAYOUT, boxOf, fileOf, lineIn, placed } from '../helpers/opened-boxes.js';
import { textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { ReaderWish, readerWishes } from '../helpers/reader-wishes.js';
import { fullStep, modified, packageOf, story, symbolAt } from '../helpers/review-package.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));

const { file, frameOfLine, group, lineOfBoxes, lineThatStandsOut, lineWithFocus, openedFile } =
  SHARED_PARTS;

/** `cart/index/total` is `total` in `src/cart/index.ts`. */
const codeAt = (name: string): ReturnType<typeof symbolAt> => {
  const parts = name.split('/');

  return symbolAt(`src/${parts.slice(0, -1).join('/')}.ts`, parts.at(-1) ?? '');
};

function changeIn(cards: readonly string[], ...links: string[]): Review {
  const [first = '', ...rest] = cards;

  return reviewOf(
    packageOf({
      stories: [
        story(modified(codeAt(first)), ...rest.map((name) => fullStep(modified(codeAt(name)), 1))),
      ],
      edgeUses: linksBetween(codeAt)(...links),
    }),
  );
}

/** One box with three files. Two links are between the first two, and one leads on to the third. */
const threeFiles = (): Review =>
  changeIn(
    ['cart/one', 'cart/two', 'pay/send', 'pay/log', 'fees/fee'],
    'cart/one > pay/send',
    'pay/log > cart/two',
    'pay/send > fees/fee',
  );

const sameNames = (): Review =>
  changeIn(
    ['cart/index/total', 'cart/index/sum', 'pay/index/send'],
    'cart/index/total > pay/index/send',
    'cart/index/sum > pay/index/send',
  );

/** Of thirty files that all use one, some find no free way to it. */
const manyUsers = (): Review => {
  const users = Array.from({ length: 30 }, (_, index) => `user${String(index + 1)}/use`);

  return changeIn(['core/run', ...users], ...users.map((user) => `${user} > core/run`));
};

const onlyBox = ({ groupedFiles: { groups } }: Review): FileGroup => {
  expect(groups).toHaveLength(1);

  return found(groups[0]);
};

const all = (selector: string): HTMLElement[] => [
  ...movingMap().querySelectorAll<HTMLElement>(selector),
];
const title = (): string => textOf(within(panel()).getByRole('heading', { level: 2 }));
const fileIn = (review: Review, name: string): GroupFile =>
  found(onlyBox(review).files.find(({ path }) => path === `src/${name}.ts`));
const titleOf = (review: Review, name: string): HTMLElement =>
  found(
    document.getElementById(elementIdOf({ group: onlyBox(review), file: fileIn(review, name) })) ??
      undefined,
  );
const frameOf = (review: Review, name: string): HTMLElement =>
  found(titleOf(review, name).closest<HTMLElement>(openedFile) ?? undefined);
const lineNames = (name: string): string[] =>
  within(screen.getByRole('toolbar', { name: `Lines of src/${name}.ts` }))
    .getAllByRole('button')
    .map((line) => (line.getAttribute('aria-label') ?? '').split(':')[0] ?? '');

function show(review: Review): Review {
  showOpenBoxes(review.groupedFiles.groups, review);

  return review;
}

/** The first line in the box, which is the one with two links in `threeFiles`. */
const pressFirst = (): void => {
  fireEvent.click(found(pressableLines()[0]));
};

const keyDown = (key: string): void => {
  fireEvent.keyDown(document.activeElement ?? document.body, { key });
};

beforeEach(() => {
  readerWishes(ReaderWish.lessMotion);
  standInForAnimations();
});

afterEach(cleanup);

describe('a press on a line between two files', () => {
  it('lists its links with the names of both files, and moves nothing', () => {
    show(threeFiles());

    const before = viewNow();

    pressFirst();

    expect(title()).toBe('cart.ts and pay.ts, 2 links');
    expect(status()).toBe('cart.ts and pay.ts, 2 links');
    expect(textOf(panel())).toContain('From cart.ts to pay.ts');
    expect(all(`${lineOfBoxes}[data-is-picked="true"]`)).toHaveLength(1);
    expect(viewNow()).toEqual(before);
  });

  it('opens a link of the list, which leads back to it', () => {
    show(threeFiles());
    pressFirst();

    const [first] = within(panel()).getAllByRole('listitem');

    press(within(found(first)).getByRole('button'));
    expect(title()).not.toContain('2 links');

    press(inPanel(/^Back to the links/u));
    expect(title()).toBe('cart.ts and pay.ts, 2 links');
  });

  it('opens the code of its only link at once', () => {
    show(threeFiles());
    fireEvent.click(found(pressableLines()[1]));

    expect(status()).toBe('send references fee');
    expect(title()).toContain('send');
  });

  it('is named on the maps by story and by folder too', () => {
    show(threeFiles());
    pressFirst();
    press(tool('Group', 'By folder'));

    expect(status()).toContain('2 links between cart.ts and pay.ts');
  });

  it('is no new pick with other cards, where it is the same line', () => {
    show(threeFiles());
    pressFirst();
    press(tool('Cards', 'Detailed'));

    expect(all(`${lineOfBoxes}[data-is-picked="true"]`)).toHaveLength(1);

    pressFirst();

    expect(status()).toBe('cart.ts and pay.ts, 2 links');
    expect(all(`${lineOfBoxes}[data-is-picked="true"]`)).toHaveLength(1);
  });

  it('keeps the list and the frames of both files when the box is closed', () => {
    const review = show(threeFiles());

    pressFirst();
    openOnly();

    expect(title()).toBe('cart.ts and pay.ts, 2 links');
    expect(all(lineOfBoxes)).toEqual([]);

    const ends = all(file).filter(({ dataset }) => dataset.isEnd === 'true');

    expect(ends).toEqual([titleOf(review, 'cart'), titleOf(review, 'pay')]);
  });

  it('shows a hostile name as the characters it is', () => {
    const send = '<script>\u202e/send';
    const shown = '<script>\\u{202e}.ts';

    show(changeIn(['cart/one', 'cart/two', send], `cart/one > ${send}`, `cart/two > ${send}`));
    pressFirst();

    expect(title()).toBe(`cart.ts and ${shown}, 2 links`);
    expect(status()).toBe(`cart.ts and ${shown}, 2 links`);
    expect(document.body.querySelector('script')).toBeNull();
  });

  it('shows the folders of two files with one name', () => {
    show(sameNames());
    pressFirst();

    expect(title()).toBe('src/cart/index.ts and src/pay/index.ts, 2 links');
    expect(status()).toBe('src/cart/index.ts and src/pay/index.ts, 2 links');

    press(tool('Group', 'Boxes of files'));

    expect(status()).toContain('2 links between src/cart/index.ts and src/pay/index.ts');
  });
});

describe('the name of such a line', () => {
  it('has the folders of a file whose name another file on the map has too', () => {
    show(
      changeIn(
        ['cart/index/total', 'pay/index/send', 'sum/all', 'sum/some'],
        'cart/index/total > sum/all',
        'sum/some > cart/index/total',
        'pay/index/send > sum/all',
      ),
    );
    pressFirst();

    expect(title()).toMatch(
      /^(src\/(cart|pay)\/index\.ts and sum\.ts|sum\.ts and src\/(cart|pay)\/index\.ts), /u,
    );
    expect(status()).toBe(title());
  });
});

describe('the end of such a line that stays in sight beside the panel', () => {
  const [ab, dei] = [lineIn('abch', 'ab').link, boxOf('dei')];

  const rightOf = (name: string): number => {
    const { x, width } = found(placed('abch').files.find(({ file: { path } }) => path === name));

    return x + width;
  };

  it('is the file further to the right, and its box while that is closed', () => {
    const last = rightOf('src/a.ts') >= rightOf('src/b.ts') ? 'a' : 'b';

    expect(endFurtherRight({ kind: MapKind.group, layout: LAYOUT }, ab)).toEqual({
      group: boxOf('abch'),
      file: fileOf(last),
    });
    expect(endFurtherRight({ kind: MapKind.group, layout: CLOSED }, ab)).toEqual({
      group: boxOf('abch'),
    });
  });

  it('is a box for a line between two boxes, also when these are open', () => {
    const between = found(
      LAYOUT.lines.find(({ link: { first, second } }) => first === boxOf('abch') && second === dei),
    ).link;

    expect(endFurtherRight({ kind: MapKind.group, layout: LAYOUT }, between)).toEqual({
      group: dei,
    });
    expect(endFurtherRight({ kind: MapKind.group, layout: LAYOUT }, undefined)).toBeUndefined();
  });
});

describe('the mouse on a line between two files', () => {
  it('makes it stand out with both, until it leaves', () => {
    show(threeFiles());
    fireEvent.pointerEnter(found(pressableLines()[0]), { pointerType: 'mouse' });

    expect(all(lineThatStandsOut)).toHaveLength(1);
    expect(all(frameOfLine)).toHaveLength(2);

    fireEvent.pointerLeave(found(pressableLines()[0]), { pointerType: 'mouse' });

    expect([...all(lineThatStandsOut), ...all(frameOfLine)]).toEqual([]);
  });

  it('gives no other frame to a file that has the one of a pick', () => {
    const review = show(threeFiles());

    press(titleOf(review, 'cart'));
    expect(frameOf(review, 'cart').dataset.isPicked).toBe('true');

    fireEvent.pointerEnter(found(pressableLines()[0]), { pointerType: 'mouse' });

    expect(all(frameOfLine)).toHaveLength(1);
  });

  it('cannot reach it under a file, in a place of its own for each box', () => {
    const review = show(threeFiles());
    const clips = [...movingMap().querySelectorAll('clipPath')];

    expect(new Set(clips.map(({ id }) => id)).size).toBe(clips.length);

    const inBox = found(
      clips.find(({ id }) => id.startsWith(elementIdOf({ group: onlyBox(review) }))),
    );

    expect(inBox.querySelector('path')?.getAttribute('d')?.match(/M/gu)).toHaveLength(4);
  });
});

describe('the lines of an opened file, for the keyboard', () => {
  it('are one stop after its cards, and named by both files', () => {
    const review = show(threeFiles());

    expect(lineNames('pay')).toEqual([
      'src/cart.ts and src/pay.ts, 2 links',
      'src/pay.ts and src/fees.ts, 1 link',
    ]);

    const stops = [...frameOf(review, 'pay').querySelectorAll<HTMLElement>('button')].filter(
      ({ tabIndex }) => tabIndex === 0,
    );

    expect(stops.at(-1)?.closest('[role="toolbar"]')).not.toBeNull();
    expect(stops.filter((stop) => stop.closest('[role="toolbar"]') !== null)).toHaveLength(1);
  });

  it('show which one has the focus, and lead back to it from the panel', () => {
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector) {
      return selector === ':focus-visible'
        ? this === document.activeElement
        : this.closest(selector) === this;
    });

    const review = show(threeFiles());
    const stop = found(
      frameOf(review, 'pay').querySelector<HTMLElement>('[role="toolbar"] button') ?? undefined,
    );

    tabTo(stop);
    expect(all(lineWithFocus)).toHaveLength(1);
    expect(all(frameOfLine)).toHaveLength(2);

    keyDown('ArrowDown');
    expect(document.activeElement).not.toBe(stop);
    expect(all(lineWithFocus)).toHaveLength(1);

    keyDown('ArrowUp');
    expect(document.activeElement).toBe(stop);
    press(stop);
    expect(isOpen()).toBe(true);

    const focus = vi.spyOn(HTMLElement.prototype, 'focus');

    press(inPanel('Close'));
    expect(document.activeElement).toBe(stop);
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: false });

    press(stop);
    openOnly();
    press(inPanel('Close'));
    expect(document.activeElement).toBe(titleOf(review, 'pay'));
    vi.restoreAllMocks();
  });
});

describe('the lines between files without a free way', () => {
  const BEHIND = /^[\d,]+ lines? behind boxes$/u;
  const listButton = (): HTMLElement | null => screen.queryByRole('button', { name: BEHIND });

  it('bring the button for the list, which goes when the box is closed', () => {
    const review = show(manyUsers());
    const count = Number.parseInt(textOf(found(listButton() ?? undefined)), 10);

    expect(count).toBeGreaterThan(1);
    expect(count).toBeLessThan(30);

    press(found(listButton() ?? undefined));

    const entries = within(panel()).getAllByRole('listitem').map(textOf);

    expect(entries).toHaveLength(count);
    expect(textOf(panel())).toContain(
      'These lines found no free way between the boxes or files, so they run straight, behind any box or file in their way.',
    );

    for (const entry of entries) {
      expect(entry).toMatch(/^src\/core\.ts and src\/user\d+\.ts, 1 link$/u);
    }

    openOnly();
    expect(listButton()).toBeNull();

    openOnly(onlyBox(review));
    expect(listButton()).not.toBeNull();
  });

  it('are picked from the list as by a press on the line', () => {
    show(manyUsers());
    press(found(listButton() ?? undefined));

    const [first] = within(panel()).getAllByRole('listitem');

    press(within(found(first)).getByRole('button'));

    expect(status()).toBe('use references run');
    expect(all(`${lineOfBoxes}[data-is-picked="true"]`)).toHaveLength(1);
  });
});

describe('the words about lines while a box is open', () => {
  const help = (): string =>
    textOf(
      found(
        document.getElementById(movingMap().getAttribute('aria-describedby') ?? '') ?? undefined,
      ),
    );

  it('name files too, and only then', () => {
    show(threeFiles());

    expect(all(group)).toHaveLength(1);
    expect(help()).toContain('Point at a line to see which two boxes or files it links, and press');
    expect(help()).toContain('Tab also goes to the cards of a file, and then to its lines.');

    openOnly();

    expect(help()).toContain('Point at a line to see which two boxes it links, and press');
    expect(help()).not.toContain('cards of a file');
  });
});
