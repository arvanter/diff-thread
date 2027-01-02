import { cleanup, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileLabel } from '../../src/map/boxes/group-text.js';
import { elementIdOf, pick } from '../../src/map/map-state.js';
import { copyFor } from '../../src/map/movement/copies.js';
import { PieceKind } from '../../src/map/movement/pieces.js';
import { PickedKind } from '../../src/model/paths.js';
import { toggleReviewed } from '../../src/model/reviewed.js';
import { found } from '../helpers/found.js';
import { codeAt, linked } from '../helpers/made-up-change.js';
import {
  boxesOnMap,
  isOpen,
  linesOnMap,
  movingMap,
  press,
  showMap,
  status,
  tabTo,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import {
  boxOnMap,
  cardNamed,
  cardOnMap,
  fileOnMap,
  openOnly,
  showOpenBoxes,
  spotOfCard,
} from '../helpers/open-boxes-page.js';
import { boxOf, fileOf } from '../helpers/opened-boxes.js';
import { textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { fullStep, modified, packageOf, story, unchanged } from '../helpers/review-package.js';
import { changeMap, changeMarks } from '../helpers/section-page.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));
vi.mock('../../src/map/boxes/group-text.js', { spy: true });

afterEach(cleanup);

const toggleMark = (name: string): void => {
  changeMarks((reviewed) => toggleReviewed(reviewed, found(cardNamed(name).node.code.piece)));
};

const { group, file, openedFile, cardInFile, square, checkBox } = SHARED_PARTS;

const allPlaces = (): unknown => ({
  view: viewNow(),
  parts: [group, file, openedFile, cardInFile, square, checkBox].map(boxesOnMap),
  lines: linesOnMap(),
});

const filledIn = (name: string): boolean[] =>
  [...fileOnMap(name).querySelectorAll<HTMLElement>(square)].map(
    ({ dataset }) => dataset.isReviewed === 'true',
  );

describe('a mark on the map with boxes of files', () => {
  it('fills the square of its card in a closed box, and is gone when it is taken away', () => {
    showOpenBoxes([]);

    expect(filledIn('a')).toEqual([false, false, false, false]);

    toggleMark('a/near');

    expect(filledIn('a')).toEqual([false, true, false, false]);
    expect(fileOnMap('a').getAttribute('aria-label')).toBe('src/a.ts, 4 cards, 1 of 4 reviewed');

    toggleMark('a/near');

    expect(filledIn('a')).toEqual([false, false, false, false]);
  });

  it.each(['Compact', 'Detailed'])('changes no place and no size on the map: %s', (cards) => {
    showOpenBoxes([boxOf('dei')]);
    press(tool('Cards', cards));

    const before = allPlaces();

    for (const name of ['a/pick', 'd/used', 'g/one']) {
      toggleMark(name);

      expect(allPlaces()).toEqual(before);
    }

    expect(filledIn('a')).toEqual([true, false, false, false]);

    toggleMark('a/pick');

    expect(allPlaces()).toEqual(before);
  });

  it('draws only its own file again', () => {
    showOpenBoxes([]);

    const drawn = vi.mocked(fileLabel);

    drawn.mockClear();
    toggleMark('c/far');

    expect(drawn.mock.calls.map(([{ path }]) => path)).toEqual(['src/c.ts']);
  });
});

describe('the check boxes in an opened box', () => {
  const showOpen = (): void => {
    showOpenBoxes([boxOf('abch')]);
  };

  const openedFileOf = (name: string): HTMLElement =>
    found(fileOnMap(name).closest<HTMLElement>(openedFile) ?? undefined);

  const ofFile = (name: string): HTMLElement =>
    found(fileOnMap(name).parentElement?.querySelector<HTMLElement>(checkBox) ?? undefined);

  const ofCard = (name: string): HTMLElement => {
    const next = cardOnMap(name).nextElementSibling;

    return found(next instanceof HTMLElement && next.matches(checkBox) ? next : undefined);
  };

  const pressedIn = (name: string): (string | null)[] =>
    [...openedFileOf(name).querySelectorAll(checkBox)].map((each) =>
      each.getAttribute('aria-pressed'),
    );

  const key = (element: Element, name: string): boolean =>
    fireEvent.keyDown(element, { key: name });

  it('follow the title of a file and each card, for the eye and for the keyboard', () => {
    showOpen();

    const names = [...openedFileOf('a').querySelectorAll('button')]
      .filter((button) => button.closest('[role="toolbar"]') === null)
      .map((button) => button.getAttribute('aria-label')?.split(', ')[0]);

    expect(names).toEqual([
      ...['src/a.ts', 'Reviewed: src/a.ts'],
      ...['pick', 'near', 'far', 'none'].flatMap((name) => [name, `Reviewed: ${name}`]),
    ]);
  });

  it('are at the right end of their card, which has room for them', () => {
    showOpen();

    const [card, box] = [cardOnMap('a/near'), ofCard('a/near')].map(({ style }) =>
      ['left', 'top', 'width', 'height'].map((side) =>
        Number.parseFloat(style.getPropertyValue(side)),
      ),
    );
    const [left = NaN, top = NaN, width = NaN, height = NaN] = found(card);

    expect(found(box).slice(0, 2)).toEqual([left + width - 26, top + (height - 24) / 2]);
  });

  it('are not there for unchanged code, and it isn’t counted', () => {
    const [kept, onItsOwn] = [codeAt('a/kept'), codeAt('c/alone')];
    const [first, second] = ['a/one', 'b/two'].map((name) => modified(codeAt(name)));

    showMap(
      packageOf({
        stories: [story(found(first), { ...fullStep(found(second), 1), via: [kept, onItsOwn] })],
        edgeUses: linked('a/one > a/kept', 'a/kept > c/alone', 'c/alone > b/two'),
        context: { symbols: [unchanged(kept, 1), unchanged(onItsOwn, 1)], edges: [], frontier: [] },
      }),
    );
    changeMap((state) => ({ ...state, shown: 'group' }));
    movingMap()
      .querySelectorAll<HTMLElement>(`${SHARED_PARTS.roundButton}[aria-label^="Open "]`)
      .forEach(press);

    expect(movingMap().querySelectorAll(SHARED_PARTS.openedFile)).toHaveLength(3);

    const boxes = [...movingMap().querySelectorAll(checkBox)].map((each) =>
      each.getAttribute('aria-label'),
    );

    expect(boxes.sort()).toEqual(
      ['Reviewed: one', 'Reviewed: src/a.ts', 'Reviewed: src/b.ts', 'Reviewed: two'].sort(),
    );

    const [ofFirstFile] = [...movingMap().querySelectorAll<HTMLElement>(checkBox)];

    press(found(ofFirstFile));

    expect(ofFirstFile?.getAttribute('aria-pressed')).toBe('true');
  });

  it('mark a card, and take its mark away, which its file says too', () => {
    showOpen();

    const count = (): string =>
      textOf(found(ofFile('a').parentElement?.querySelector('[aria-hidden="true"]') ?? undefined));

    expect(count()).toBe('4');

    press(ofCard('a/near'));

    expect(pressedIn('a')).toEqual(['mixed', 'false', 'true', 'false', 'false']);
    expect(count()).toBe('1 of 4');
    expect(fileOnMap('a').getAttribute('aria-label')).toContain('1 of 4 reviewed');

    press(ofCard('a/near'));

    expect(pressedIn('a')).toEqual(['false', 'false', 'false', 'false', 'false']);
    expect(count()).toBe('4');
  });

  it('mark all of a file when some are marked, and then none', () => {
    showOpen();
    press(ofCard('a/near'));
    press(ofFile('a'));

    expect(pressedIn('a')).toEqual(['true', 'true', 'true', 'true', 'true']);
    expect(pressedIn('b')).toEqual(['false', 'false']);

    press(ofFile('a'));

    expect(pressedIn('a')).toEqual(['false', 'false', 'false', 'false', 'false']);
  });

  it.each(['Compact', 'Detailed'])('pick, open and move nothing: %s', (cards) => {
    showOpen();
    press(tool('Cards', cards));

    const before = [allPlaces(), status(), isOpen()];

    for (const box of [ofCard('a/near'), ofFile('a'), ofFile('a'), ofCard('b/user')]) {
      press(box);

      expect([allPlaces(), status(), isOpen()]).toEqual(before);
    }

    expect(isOpen()).toBe(false);
  });

  it('keep the pick that was there', () => {
    showOpen();
    changeMap((state) => pick(state, { kind: PickedKind.file, file: fileOf('a') }));

    const before = status();

    press(ofFile('a'));
    press(ofCard('b/user'));

    expect(status()).toBe(before);
    expect(openedFileOf('a').dataset.isPicked).toBe('true');
  });

  it('only mark with Enter, where that would close the box of a picked file', () => {
    showOpen();
    changeMap((state) => pick(state, { kind: PickedKind.group, group: boxOf('abch') }));

    expect(key(ofFile('a'), 'Enter')).toBe(true);
    expect(boxOnMap('abch').querySelector(openedFile)).not.toBeNull();
  });

  it('let the arrow keys go on from their card or file, and Escape let go of the pick', () => {
    showOpen();

    for (const [stop, box] of [
      [cardOnMap('a/near'), ofCard('a/near')],
      [fileOnMap('b'), ofFile('b')],
    ] as const) {
      for (const arrow of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
        const [fromStop, fromBox] = [stop, box].map((each) => {
          tabTo(each);
          key(each, arrow);

          return document.activeElement === each ? 'stays' : document.activeElement?.id;
        });

        expect(fromBox).toBe(fromStop);
      }
    }

    changeMap((state) => pick(state, { kind: PickedKind.file, file: fileOf('a') }));
    key(ofCard('a/near'), 'Escape');

    expect(status()).toBe('');
  });

  it('give the focus to their file when their box closes around it', () => {
    showOpen();
    tabTo(ofCard('a/near'));
    openOnly();

    expect(document.activeElement).toBe(fileOnMap('a'));

    openOnly(boxOf('abch'));
    tabTo(ofFile('b'));
    openOnly();

    expect(document.activeElement).toBe(fileOnMap('b'));
  });

  it('take no focus that has gone elsewhere before their box closes', () => {
    showOpen();
    tabTo(ofCard('a/near'));
    ofCard('a/near').blur();
    openOnly();

    expect(document.activeElement).toBe(document.body);
  });

  it('move with their card, at its right end however wide that is on the way', () => {
    showOpen();
    press(ofCard('a/near'));

    const spot = found(spotOfCard('a/near'));
    const place = { x: 0, y: 0, width: 100, height: 28, zoom: 1 };
    const copy = found(
      copyFor(
        {
          id: elementIdOf(spot),
          kind: PieceKind.card,
          group: spot.group,
          from: place,
          to: place,
        },
        found(movingMap().querySelector('.stories') ?? undefined),
      ),
    ).element;
    const [box, ...more] = copy.querySelectorAll<HTMLElement>(checkBox);

    expect(more).toEqual([]);
    expect(box?.getAttribute('aria-pressed')).toBe('true');
    expect(box?.id).toBe('');
    expect([box?.style.left, box?.style.right, box?.style.top]).toEqual([
      'auto',
      '2px',
      'calc(50% - 12px)',
    ]);
  });
});
