/// <reference lib="dom" />
import type { Page } from '@playwright/test';
import { laidOver, ratioOf, type Rgb } from '../../../../web/test/helpers/contrast.js';
import type { MarksOfLine } from '../../../../web/test/helpers/lines-of-each-kind.js';
import { KINDS_OF_FILE, PARTS } from './drawn-as-counted.js';

/** To the map, and on to the next card. */
export const MAIN_BUTTONS = ['main h1 ~ a[href="#map"]', 'main button[data-is-main="true"]'];
const TAB = 'nav a[aria-current]';
const WITHOUT_FILL = `${PARTS.checkBox}, [data-is-bare]`;
const ON = `main button[aria-pressed="true"]:not(${PARTS.checkBox})`;

/** Whatever is on, in each of the styles that a button has. */
export const ALL_ON = [
  ON,
  `${PARTS.pathButton}[aria-pressed="true"]`,
  `${PARTS.folderLink}[aria-pressed="true"]`,
];

const OPEN_PLACE = 'mark[data-place="open"]';

/** A sign with a ground of its own, and the place in the code where the reader is. */
export const FILLED_OTHERWISE = [OPEN_PLACE, PARTS.tick];

/** What a path or “Show only” leaves out. */
export const DIMMED = ':is([data-has-fact="false"], [data-is-on-path="false"])';

/** What has nothing to do with a pick on the map with boxes of files. */
const DIMMED_BY_PICK = `:is(${PARTS.group}, ${PARTS.file})[data-is-dimmed="true"]`;

/** A line that a path or a pick lights, or that is picked itself. */
const LIT_LINE = ':is([data-kind], [data-lit], [data-is-picked="true"])';

/** What a pick shows on a box and on a file, each with a frame of its own. */
const LOOKS_OF_A_PICK = [PARTS.group, PARTS.file].flatMap((part) => [
  `${part}[data-lit="in"][data-is-further="false"]`,
  `${part}[data-lit="out"][data-is-further="false"]`,
  `${part}[data-lit="both"][data-is-further="false"]`,
  `${part}[data-is-further="true"]`,
  `${part}[data-is-picked="true"]`,
  `${part}[data-is-end="true"]`,
]);

/** What has a frame of its own in the styles. */
export const FRAMED = [
  ...MAIN_BUTTONS,
  TAB,
  ...ALL_ON,
  `main button[aria-pressed="false"]:not(${WITHOUT_FILL})`,
  `main button[aria-disabled="true"]:not(${WITHOUT_FILL})`,
  ...['none', 'some', 'all'].map((checked) => `[data-checked="${checked}"]`),
  ...['false', 'true'].map((isReviewed) => `${PARTS.square}[data-is-reviewed="${isReviewed}"]`),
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
  ...LOOKS_OF_A_PICK,
  `${PARTS.group}[data-is-around="true"]`,
];

/** What is filled behind its words or its sign. */
export const FILLED_BEHIND_WORDS = [...MAIN_BUTTONS, TAB, ...ALL_ON, ...FILLED_OTHERWISE];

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
  /** Of what can be pressed, of check boxes and of the squares on a closed file, also a frame that should be there and isn’t. */
  frames: Drawn[];
  /** And the signs on buttons. */
  words: Drawn[];
  /** With their arrowheads and rings, on the map and in the legend. */
  lines: (Colored & { isOnPath: boolean; strength: number; betweenBoxes?: MarksOfLine })[];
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
    pressable: `a, button, summary, ${PARTS.box}, ${PARTS.group}, [data-checked], ${PARTS.square}`,
    framed: FRAMED,
    looksOfWords: [...FILLED_BEHIND_WORDS, ...DIMMED_WORDS],
    dimmed: `${DIMMED}, ${DIMMED_BY_PICK}, ${DIMMED} + ${PARTS.circleButton}`,
    litLine: LIT_LINE,
    unseen: PARTS.unseenWords,
    lineOfBoxes: `${PARTS.viewport} ${PARTS.lineOfBoxes}`,
  };

  return page
    .locator('body')
    .evaluate((body, { pressable, framed, looksOfWords, dimmed, litLine, unseen, lineOfBoxes }) => {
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

      /** On the map with boxes of files an outline or a layer above it covers the border. */
      const frameOf = (element: Element): Color => {
        const own = getComputedStyle(element);
        const layer = getComputedStyle(element, '::after');

        if (own.outlineStyle !== 'none' && parseFloat(own.outlineWidth) > 0) {
          return colorOf(own.outlineColor);
        }

        if (layer.content !== 'none' && parseFloat(layer.borderTopWidth) > 0) {
          const [red, green, blue, share] = colorOf(layer.borderTopColor);

          return [red, green, blue, share * Number(layer.opacity)];
        }

        return colorOf(parseFloat(own.borderTopWidth) > 0 ? own.borderTopColor : 'rgb(0 0 0 / 0)');
      };

      const frames = Array.from(body.querySelectorAll<HTMLElement>(pressable))
        .filter((element) => element.checkVisibility())
        .map((element) => ({
          what: element.ariaLabel ?? element.innerText,
          color: frameOf(element),
          behind: groundsFrom(element.parentElement),
          isDimmed: isDimmed(element),
          looks: framed.filter((look) => element.matches(look)),
        }))
        .filter(({ color: [, , , share], looks }) => share > 0 || looks.length > 0);

      const strengthOf = (element: Element | null): number =>
        element === null
          ? 1
          : Number(getComputedStyle(element).opacity) * strengthOf(element.parentElement);

      const lines = Array.from(body.querySelectorAll('g[data-old-use] > path'), (path) => {
        const { stroke, fill } = getComputedStyle(path);
        const boxLine = path.closest<SVGGElement>(lineOfBoxes);

        return {
          what: path.parentElement?.closest('li')?.textContent ?? 'a line on the map',
          color: colorOf(stroke === 'none' ? fill : stroke),
          isOnPath: path.parentElement?.matches(litLine) === true,
          strength: strengthOf(path),
          ...(boxLine === null
            ? {}
            : {
                betweenBoxes: {
                  isOld: boxLine.dataset.oldUse === 'true',
                  isThrough: boxLine.dataset.isThrough === 'true',
                },
              }),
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

      const signs = Array.from(body.querySelectorAll<SVGElement>('button [data-icon]'))
        .filter((sign) => sign.checkVisibility())
        .map((sign) => ({
          what: `the sign on ${sign.closest('button')?.ariaLabel ?? 'a button'}`,
          color: colorOf(getComputedStyle(sign).color),
          behind: groundsFrom(sign),
          isDimmed: isDimmed(sign),
          looks: looksOfWords.filter((look) => sign.closest(look) !== null),
        }));

      return {
        frames,
        words: [...words, ...signs],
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
