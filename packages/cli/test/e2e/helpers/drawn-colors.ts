/// <reference lib="dom" />
import type { Page } from '@playwright/test';
import { laidOver, ratioOf, type Rgb } from '../../../../web/test/helpers/contrast.js';
import type { KindOfLine } from '../../../../web/test/helpers/lines-of-each-kind.js';
import { KINDS_OF_FILE, PARTS } from './drawn-as-counted.js';

export const MAIN_BUTTON = 'main h1 ~ a[href="#map"]';
const TAB = 'nav a[aria-current]';
const ON = 'main button[aria-pressed="true"]';

/** Whatever is on, in each of the styles that a button has. */
export const ALL_ON = [
  ON,
  `${PARTS.pathButton}[aria-pressed="true"]`,
  `${PARTS.folderLink}[aria-pressed="true"]`,
];

const SIGN_IN_ON = `${ON} > [aria-hidden="true"]`;
const OPEN_PLACE = 'mark[data-place="open"]';

/** A sign with a ground of its own, and the place in the code where the reader is. */
export const FILLED_OTHERWISE = [SIGN_IN_ON, OPEN_PLACE, PARTS.tick];

/** What a path or “Show only” leaves out. */
export const DIMMED = ':is([data-has-fact="false"], [data-is-on-path="false"])';

/** What has a frame of its own in the styles. */
export const FRAMED = [
  MAIN_BUTTON,
  TAB,
  ...ALL_ON,
  'main button[aria-pressed="false"]',
  'main button[aria-disabled="true"]',
  PARTS.pathButton,
  PARTS.folderLink,
  `${PARTS.card}[data-kind="changed"]`,
  `${PARTS.card}[data-kind="unchanged"]`,
  `${PARTS.card}[data-kind="tag"]`,
  `${PARTS.card}[aria-current]`,
  `${PARTS.card}[data-has-fact="true"]`,
  `${PARTS.card}[data-is-on-path="true"]`,
  `[data-picked="circle"] ${PARTS.card}[data-is-on-path="true"]`,
  `${PARTS.box}[data-open="true"]`,
  `${PARTS.box}[data-open="false"]`,
  `${PARTS.box}[data-has-fact="true"]`,
  `${PARTS.box}[data-is-on-path="true"]`,
  PARTS.group,
  ...KINDS_OF_FILE,
  `${PARTS.file}[aria-current]`,
];

/** What is filled behind its words or its sign. */
export const FILLED_BEHIND_WORDS = [MAIN_BUTTON, TAB, ...ALL_ON, ...FILLED_OTHERWISE];

const ROW = '> span > span + span';

/** Where the words of what is dimmed can have a color of their own. */
export const DIMMED_WORDS = [
  `${PARTS.card}[data-has-fact="false"] ${ROW}`,
  `${PARTS.card}[data-is-on-path="false"] ${ROW}`,
  `${PARTS.card}[data-kind="unchanged"]${DIMMED} bdi`,
  `${PARTS.box}[data-has-fact="false"] h2`,
  `${PARTS.box}[data-is-on-path="false"] h2`,
  `[data-is-on-path="false"] ${PARTS.folderLink}`,
  `${PARTS.card}${DIMMED} + ${PARTS.circleButton}`,
];

/** Red, green and blue, and the share that covers what is behind it. */
type Color = [red: number, green: number, blue: number, share: number];

interface Colored {
  what: string;
  color: Color;
}

export interface Drawn extends Colored {
  /** From the nearest to the one that nothing shows through. */
  behind: Color[];
  isDimmed: boolean;
  /** Which of the lists above it is, or stands in. */
  looks: string[];
}

export interface DrawnColors {
  /** Of what can be pressed, also a frame that should be there and isn’t. */
  frames: Drawn[];
  words: Drawn[];
  /** With their arrowheads and rings, on the map and in the legend. */
  lines: (Colored & { isOnPath: boolean; strength: number; betweenBoxes?: KindOfLine })[];
  system: { CanvasText: Color; GrayText: Color; Highlight: Color };
  /** What the page fills its main button and what is on with. */
  fills: { path: Color; ink: Color };
}

function laid([red, green, blue, share]: Color, under: Rgb): Rgb {
  return laidOver([red, green, blue], under, share);
}

export function contrastOfDrawn({ color, behind }: Drawn): number {
  const ground = behind.reduceRight<Rgb>((under, each) => laid(each, under), [0, 0, 0]);

  return ratioOf(laid(color, ground), ground);
}

export function drawnColors(page: Page): Promise<DrawnColors> {
  const names = {
    pressable: `a, button, summary, ${PARTS.box}, ${PARTS.group}`,
    framed: FRAMED,
    looksOfWords: [...FILLED_BEHIND_WORDS, ...DIMMED_WORDS],
    dimmed: `${DIMMED}, ${DIMMED} + ${PARTS.circleButton}`,
    unseen: PARTS.unseenWords,
    lineOfBoxes: `${PARTS.viewport} ${PARTS.lineOfBoxes}`,
  };

  return page
    .locator('body')
    .evaluate((body, { pressable, framed, looksOfWords, dimmed, unseen, lineOfBoxes }) => {
      const colorOf = (text: string): Color => {
        const [red = NaN, green = NaN, blue = NaN, share = 1] = Array.from(
          text.matchAll(/[\d.]+/g),
          ([part]) => Number(part),
        );

        return [red, green, blue, share];
      };

      const colorNamed = (name: string): Color => {
        const probe = body.appendChild(document.createElement('span'));

        probe.style.color = name;

        const color = colorOf(getComputedStyle(probe).color);

        probe.remove();

        return color;
      };

      const groundsFrom = (element: Element | null): Color[] => {
        if (element === null) {
          return [];
        }

        const ground = colorOf(getComputedStyle(element).backgroundColor);

        return ground[3] === 1 ? [ground] : [ground, ...groundsFrom(element.parentElement)];
      };

      /** Without `forced-color-adjust: none` the browser lays a box behind words there. */
      const groundsOfWords = (element: Element): Color[] => {
        const hasBox =
          matchMedia('(forced-colors: active)').matches &&
          getComputedStyle(element).getPropertyValue('forced-color-adjust') !== 'none';

        return groundsFrom(hasBox ? document.documentElement : element);
      };

      const isDimmed = (element: Element): boolean => element.closest(dimmed) !== null;

      const frames = Array.from(body.querySelectorAll<HTMLElement>(pressable))
        .filter((element) => element.checkVisibility())
        .map((element) => {
          const { borderTopWidth, borderTopColor } = getComputedStyle(element);

          return {
            what: element.ariaLabel ?? element.innerText,
            color: colorOf(parseFloat(borderTopWidth) > 0 ? borderTopColor : 'rgb(0 0 0 / 0)'),
            behind: groundsFrom(element.parentElement),
            isDimmed: isDimmed(element),
            looks: framed.filter((look) => element.matches(look)),
          };
        })
        .filter(({ color: [, , , share], looks }) => share > 0 || looks.length > 0);

      const strengthOf = (element: Element | null): number =>
        element === null
          ? 1
          : Number(getComputedStyle(element).opacity) * strengthOf(element.parentElement);

      const kindOf = ({ oldUse, isThrough }: DOMStringMap): KindOfLine => {
        if (isThrough === 'true') {
          return oldUse === 'true' ? 'dottedAndOld' : 'dotted';
        }

        return oldUse === 'true' ? 'dashed' : 'solid';
      };

      const lines = Array.from(body.querySelectorAll('g[data-old-use] > path'), (path) => {
        const { stroke, fill } = getComputedStyle(path);
        const boxLine = path.closest<SVGGElement>(lineOfBoxes);

        return {
          what: path.parentElement?.closest('li')?.textContent ?? 'a line on the map',
          color: colorOf(stroke === 'none' ? fill : stroke),
          isOnPath: path.parentElement?.hasAttribute('data-kind') === true,
          strength: strengthOf(path),
          ...(boxLine === null ? {} : { betweenBoxes: kindOf(boxLine.dataset) }),
        };
      });

      const words: Drawn[] = [];
      const texts = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      const place = document.createRange();

      while (texts.nextNode() !== null) {
        const { parentElement: element, textContent } = texts.currentNode;

        place.selectNodeContents(texts.currentNode);

        const { left, width, height } = place.getBoundingClientRect();

        if (
          element !== null &&
          textContent?.trim() !== '' &&
          width > 0 &&
          height > 0 &&
          left + 1 < element.getBoundingClientRect().right &&
          element.closest(unseen) === null
        ) {
          words.push({
            what: textContent ?? '',
            color: colorOf(getComputedStyle(element).color),
            behind: groundsOfWords(element),
            isDimmed: isDimmed(element),
            looks: looksOfWords.filter((look) => element.closest(look) !== null),
          });
        }
      }

      return {
        frames,
        words,
        lines,
        system: {
          CanvasText: colorNamed('CanvasText'),
          GrayText: colorNamed('GrayText'),
          Highlight: colorNamed('Highlight'),
        },
        fills: { path: colorNamed('var(--path)'), ink: colorNamed('var(--ink)') },
      };
    }, names);
}
