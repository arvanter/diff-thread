/// <reference lib="dom" />
import type { Page } from '@playwright/test';

/** What has its counted height in its `style`, or in that of its row, and whether a line fills it. */
const LINES = {
  '.name-lines > *': true,
  '.circle-line': true,
  '.story-size': true,
  '.card-row': false,
  '.card-row > .chip': false,
  '.use-row': false,
};

/** Of these only the words count, and not the room after them. */
const WORDS = ['h2 .name-lines > *', 'h2 button > .name-line', '.story-size'];

/** None may cover another one, or leave the box it is in. */
const THINGS = [
  ...WORDS,
  '.story-warnings li',
  '.reviewed-count',
  '.path-button',
  '.use-row',
  '.card',
  '.card .reviewed-sign',
  '.circle-button',
];

const PLACES = {
  circle: 'the button of a circle on its row',
  path: 'the button for a path beside its line',
  uses: 'the first link of a folder below the lines',
  end: 'the end of a closed story below its last line',
};

/** What the rules find although it is meant to be so, and why, as long as the two still touch. */
const ON_PURPOSE = {
  '.card + .circle-button': 'The button writes out the circles of the row it lies on.',
  '.reviewed-count and the edge of its box': 'It lies on the edge, where no words are.',
};

function heightOf(line: string): string {
  return `the height of ${line}`;
}

/** What a test has to come across: a rule or an exception that meets nothing says nothing. */
export const TO_BE_SEEN = [
  ...Object.keys(LINES).map(heightOf),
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
    lines: Object.entries(LINES).map(([line, isFilled]) => ({
      line,
      isFilled,
      what: heightOf(line),
    })),
    things: THINGS.map((thing) => ({ thing, isWords: WORDS.includes(thing) })),
    places: PLACES,
    onPurpose: Object.keys(ON_PURPOSE),
  };

  return page.locator('.stories').evaluate((map, { lines, things, places, onPurpose }) => {
    const seen = new Set<string>();
    const wrong: string[] = [];
    const viewport = map.closest('.react-flow__viewport') ?? map;
    const zoom = new DOMMatrixReadOnly(getComputedStyle(viewport).transform).a;

    /** Then the frame of a card on a circle is thicker than its padding makes room for. */
    const isHighContrast = matchMedia('(forced-colors: active)').matches;

    const all = (within: Element, selector: string): HTMLElement[] =>
      Array.from(within.querySelectorAll<HTMLElement>(selector));

    const one = (within: Element, selector: string): HTMLElement => {
      const [first] = all(within, selector);

      if (first === undefined) {
        throw new Error(`no ${selector} in “${within.textContent}”`);
      }

      return first;
    };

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
        if (texts.currentNode.parentElement?.closest('.visually-hidden') === null) {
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
      const last = all(box, '.story-size, .story-warnings li').at(-1);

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

    const comparePlaces = (box: HTMLElement): void => {
      const isOpen = box.dataset.open === 'true';

      for (const button of all(box, '.circle-button')) {
        const { height } = button.style;
        const card = button.previousElementSibling ?? box;
        const row = placeOf(one(card, `.card-row[style*="height: ${height}"]`));
        const { left, right, top, bottom } = placeOf(button);
        const sides: [number, number][] = [
          [row.left, left],
          [row.right, right],
        ];

        meet(places.circle, button, [
          [row.top, top],
          [row.bottom, bottom],
          ...(isHighContrast ? [] : sides),
        ]);
      }

      for (const button of all(box, '.path-button')) {
        const line = one(box, isOpen ? 'h2 button > .name-line' : '.story-size');
        const { top, bottom } = placeOf(button);
        const middle = placeOf(line).top + pixels(line, 'line-height') / 2;

        meet(places.path, line, [[middle, (top + bottom) / 2]]);
      }

      for (const link of all(box, '.use-row').slice(0, 1)) {
        meet(places.uses, link, [[endOfLines(box), placeOf(link).top]]);
      }

      if (!isOpen && !box.matches('.folder-box')) {
        const title = one(box, 'h2 button');
        const end = endOfLines(box) + pixels(title, 'padding-top');

        meet(places.end, title, [[end, placeOf(box).bottom + pixels(box, 'border-top-width')]]);
      }
    };

    const compareThings = (box: Element): void => {
      const edge = placeOf(box);
      const frame = pixels(box, 'border-top-width');
      const found = things.flatMap(({ thing, isWords }) =>
        all(box, thing).map((element) => ({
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
      all(map, line.line).forEach((element) => {
        compareLine(element, line);
      });
    }

    for (const box of all(map, '.story-box')) {
      comparePlaces(box);
      compareThings(box);
    }

    return { seen: [...seen], wrong };
  }, rules);
}
