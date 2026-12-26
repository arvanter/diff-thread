/// <reference lib="dom" />
import type { Page } from '@playwright/test';
import { CARD_SIDE } from '../../../../web/src/map/card-text.js';
import { mapOf } from './open-change.js';

const BOX = '[data-open]';
const CARD = 'button[data-kind]';
const BUTTON = 'button:not([data-kind])';
const CIRCLE_BUTTON = `${BUTTON}:is([aria-label^="Circular dependency: "], [aria-label*=" circular dependencies: "])`;

/** The map writes the height that it counted for a line in its `style`, and no width. */
const COUNTED = '[style*="height"]:not([style*="width"])';

/**
 * How each part of the map is found: by what it is, what it says or where it stands, and by the
 * name of a style only where nothing else is there.
 */
export const PARTS = {
  viewport: '.react-flow__viewport',
  box: BOX,
  storyBox: `${BOX}:has(> h2 > [aria-label^="Story "])`,
  folderBox: `${BOX}:has(> h2 > :is([aria-label^="Folder "], [aria-label^="Files directly in "], [aria-label="The top folder"]))`,
  title: 'h2 > button',
  titleLine: `h2 ${COUNTED}`,
  openTitle: `${BOX}[data-open="true"] > h2 > button > b + span`,
  reviewedCount: 'h2 + p',
  boxSize: `${BOX} > div > p`,
  warning: `${BOX} > div li`,
  pathButton: `${BUTTON}[aria-label^="Path of story "]`,
  folderLink: `${BUTTON}:is([aria-label^="Uses "], [aria-label^="Used "])`,
  card: CARD,
  cardWords: `${CARD} > span`,
  nameLine: `${CARD} > span > span ${COUNTED}`,
  wordsAboveName: `:is(${CARD} > span > span, h2) ${COUNTED}:not(:last-child, :has(bdi))`,
  row: `${CARD} > span > ${COUNTED}`,
  chip: `${CARD} > span > ${COUNTED} > :only-child:not(:has(> bdi))`,
  tick: `${CARD} > span > [aria-hidden="true"]`,
  circleButton: CIRCLE_BUTTON,
  circleLine: `${CIRCLE_BUTTON} > ${COUNTED}`,
  unseenWords: '.visually-hidden',
} as const;

type Part = keyof typeof PARTS;

/** As high as was counted; the other lines only have to fit. */
const FILLED_LINES: Part[] = ['titleLine', 'nameLine', 'circleLine', 'boxSize'];

/** What has its counted height in its `style`, or in that of its row. */
const LINES: Part[] = [...FILLED_LINES, 'row', 'chip', 'folderLink'];

/** Of these only the words count, and not the room after them. */
const WORDS: Part[] = ['titleLine', 'openTitle', 'boxSize'];

/** None may cover another one, or leave the box it is in. */
const THINGS: Part[] = [
  ...WORDS,
  'warning',
  'reviewedCount',
  'pathButton',
  'folderLink',
  'card',
  'tick',
  'circleButton',
];

const PLACES = {
  words: 'the words of a card beside its edges',
  corners: 'the words of a card inside its round corners',
  circle: 'the button of a circle on its row',
  path: 'the button for a path beside its line',
  uses: 'the first link of a folder below the lines',
  count: 'the count of a box above its title and its buttons',
  end: 'the end of a closed story below its last line',
};

/** What the rules find although it is meant to be so, and why, as long as the two still touch. */
const ON_PURPOSE = {
  'card + circleButton': 'The button writes out the circles of the row it lies on.',
  'reviewedCount and the edge of its box': 'It lies on the edge, where no words are.',
};

function heightOf(line: string): string {
  return `the height of ${line}`;
}

/** What a test has to come across: a rule or an exception that meets nothing says nothing. */
export const TO_BE_SEEN = [
  ...LINES.map(heightOf),
  ...THINGS,
  ...Object.values(PLACES),
  ...Object.keys(ON_PURPOSE),
];

export interface DrawnMap {
  /** Names of `TO_BE_SEEN`. */
  seen: string[];
  /** What is drawn in another way than the map counted, and by how many pixels at full size. */
  wrong: string[];
}

type Place = Record<'left' | 'right' | 'top' | 'bottom', number>;

export function drawnMap(page: Page): Promise<DrawnMap> {
  const rules = {
    parts: PARTS,
    lines: LINES.map((line) => ({
      line,
      isFilled: FILLED_LINES.includes(line),
      what: heightOf(line),
    })),
    things: THINGS.map((thing) => ({ thing, isWords: WORDS.includes(thing) })),
    places: PLACES,
    cardSide: CARD_SIDE,
    onPurpose: Object.keys(ON_PURPOSE),
  };

  return mapOf(page).evaluate((map, { parts, lines, things, places, cardSide, onPurpose }) => {
    const seen = new Set<string>();
    const wrong: string[] = [];

    const all = (within: Element, selector: string): HTMLElement[] =>
      Array.from(within.querySelectorAll<HTMLElement>(selector));

    const one = (within: Element, selector: string): HTMLElement => {
      const [first] = all(within, selector);

      if (first === undefined) {
        throw new Error(`no ${selector} in “${within.textContent}”`);
      }

      return first;
    };

    const zoom = new DOMMatrixReadOnly(getComputedStyle(one(map, parts.viewport)).transform).a;

    const pixels = (element: Element, ...properties: string[]): number =>
      properties
        .map((property) => parseFloat(getComputedStyle(element).getPropertyValue(property)))
        .reduce((sum, each) => sum + each, 0);

    const placeOf = (shown: Element, end = Infinity): Place => {
      const { left, right, top, bottom } = shown.getBoundingClientRect();

      return {
        left: left / zoom,
        right: Math.min(right / zoom, end),
        top: top / zoom,
        bottom: bottom / zoom,
      };
    };

    const endOfWords = (element: Element): number => {
      const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const words = document.createRange();
      const ends: number[] = [];

      while (texts.nextNode() !== null) {
        if (texts.currentNode.parentElement?.closest(parts.unseenWords) === null) {
          words.selectNodeContents(texts.currentNode);
          ends.push(...Array.from(words.getClientRects(), ({ right }) => right / zoom));
        }
      }

      return Math.max(...ends);
    };

    const compare = (
      what: string,
      where: HTMLElement,
      { off, most }: { off: number; most: number },
    ): void => {
      const isOff = !(off <= most);
      const isOnPurpose = onPurpose.includes(what) && off < where.offsetHeight;

      if (isOff || !isOnPurpose) {
        seen.add(what);
      }

      if (isOff && !isOnPurpose) {
        wrong.push(`${what}: ${off.toFixed(2)} off in “${where.textContent}”`);
      }
    };

    const compareLine = (
      element: HTMLElement,
      { isFilled, what }: (typeof lines)[number],
    ): void => {
      const row = element.style.height === '' ? (element.parentElement ?? element) : element;
      const counted = parseFloat(row.style.height);
      const { top, bottom } = placeOf(row);
      const more =
        pixels(element, 'line-height', 'padding-top', 'padding-bottom') +
        pixels(element, 'border-top-width', 'border-bottom-width') -
        counted;

      compare(what, element, {
        off: Math.max(Math.abs(bottom - top - counted), isFilled ? Math.abs(more) : more),
        most: 0.5,
      });
    };

    const endOfLines = (box: Element): number => {
      const last = all(box, `${parts.boxSize}, ${parts.warning}`).at(-1);

      return last === undefined ? NaN : placeOf(last).bottom + pixels(last, 'margin-bottom');
    };

    const meet = (
      what: string,
      where: HTMLElement,
      pairs: [drawn: number, counted: number][],
    ): void => {
      const off = Math.max(...pairs.map(([drawn, counted]) => Math.abs(drawn - counted)));

      compare(what, where, { off, most: 0.5 });
    };

    /** How far the words lie outside the curve of a corner. */
    const outsideCorners = (card: HTMLElement): number => {
      const { left, right, top, bottom } = placeOf(card);
      const most = Math.min(right - left, bottom - top) / 2;
      const radius = Math.min(pixels(card, 'border-top-left-radius'), most);
      const beyond = (at: number, start: number, end: number): number =>
        Math.max(start + radius - at, at - end + radius, 0);

      return Math.max(
        ...all(card, `${parts.nameLine}, ${parts.row}`).flatMap((line) => {
          const place = placeOf(line, endOfWords(line));
          const room = (place.bottom - place.top - pixels(line, 'font-size')) / 2;

          return [place.left, place.right].flatMap((x) =>
            [place.top + room, place.bottom - room].map(
              (y) => Math.hypot(beyond(x, left, right), beyond(y, top, bottom)) - radius,
            ),
          );
        }),
      );
    };

    const compareCards = (box: HTMLElement): void => {
      for (const words of all(box, parts.cardWords)) {
        const card = placeOf(words.parentElement ?? box);
        const { left, right } = placeOf(words);

        meet(places.words, words, [
          [left - card.left, cardSide],
          [card.right - right, cardSide],
        ]);
      }

      for (const card of all(box, parts.card)) {
        compare(places.corners, card, { off: outsideCorners(card), most: 0 });
      }

      for (const button of all(box, parts.circleButton)) {
        const { height } = button.style;
        const card = button.previousElementSibling ?? box;
        const row = placeOf(one(card, `${parts.row}[style*="height: ${height}"]`));
        const { left, right, top, bottom } = placeOf(button);

        meet(places.circle, button, [
          [row.left, left],
          [row.right, right],
          [row.top, top],
          [row.bottom, bottom],
        ]);
      }
    };

    const comparePlaces = (box: HTMLElement): void => {
      const isOpen = box.dataset.open === 'true';

      for (const button of all(box, parts.pathButton)) {
        const line = one(box, isOpen ? parts.openTitle : parts.boxSize);
        const { top, bottom } = placeOf(button);
        const middle = placeOf(line).top + pixels(line, 'line-height') / 2;

        meet(places.path, line, [[middle, (top + bottom) / 2]]);
      }

      for (const link of all(box, parts.folderLink).slice(0, 1)) {
        meet(places.uses, link, [[endOfLines(box), placeOf(link).top]]);
      }

      for (const count of all(box, parts.reviewedCount)) {
        const below = [...all(box, parts.titleLine), ...all(box, parts.pathButton)];
        const highest = Math.min(...below.map((element) => placeOf(element).top));

        meet(places.count, count, [[Math.max(placeOf(count).bottom, highest), highest]]);
      }

      if (!isOpen && !box.matches(parts.folderBox)) {
        const title = one(box, parts.title);
        const end = endOfLines(box) + pixels(title, 'padding-top');

        meet(places.end, title, [[end, placeOf(box).bottom + pixels(box, 'border-top-width')]]);
      }
    };

    const compareThings = (box: Element): void => {
      const edge = placeOf(box);
      const frame = pixels(box, 'border-top-width');
      const found = things.flatMap(({ thing, isWords }) =>
        all(box, parts[thing]).map((element) => ({
          thing,
          element,
          place: placeOf(element, isWords ? endOfWords(element) : undefined),
        })),
      );

      for (const [index, { thing, element, place }] of found.entries()) {
        const { left, right, top, bottom } = place;
        const out = [
          edge.left - left,
          right - edge.right,
          edge.top + frame - top,
          bottom - edge.bottom + frame,
        ];

        seen.add(thing);
        compare(`${thing} and the edge of its box`, element, { off: Math.max(...out), most: 1 });

        for (const other of found.slice(index + 1)) {
          const shared = Math.min(
            Math.min(right, other.place.right) - Math.max(left, other.place.left),
            Math.min(bottom, other.place.bottom) - Math.max(top, other.place.top),
          );

          if (!element.contains(other.element) && !other.element.contains(element)) {
            const isNext = other.element.previousElementSibling === element;

            compare(`${thing} ${isNext ? '+' : 'and'} ${other.thing}`, element, {
              off: shared,
              most: 1,
            });
          }
        }
      }
    };

    for (const line of lines) {
      all(map, parts[line.line]).forEach((element) => {
        compareLine(element, line);
      });
    }

    for (const box of all(map, parts.box)) {
      compareCards(box);
      comparePlaces(box);
      compareThings(box);
    }

    return { seen: [...seen], wrong };
  }, rules);
}
