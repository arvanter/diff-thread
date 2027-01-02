/// <reference lib="dom" />
import { isDeepStrictEqual } from 'node:util';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { ReviewPackage } from '@diffthread/core/types';
import { aroundAPick } from '../../../web/test/helpers/around-a-pick.js';
import { changeInFolders } from '../../../web/test/helpers/change-in-folders.js';
import { everyFile } from '../../../web/test/helpers/every-file.js';
import { everyKind } from '../../../web/test/helpers/every-kind.js';
import {
  KINDS_OF_LINE,
  kindOfLine,
  linesOfEachKind,
} from '../../../web/test/helpers/lines-of-each-kind.js';
import { markedFile } from '../../../web/test/helpers/marked-file.js';
import { modified, symbolAt } from '../../../web/test/helpers/review-package.js';
import { smallChange } from '../../../web/test/helpers/small-change.js';
import { usedByMany } from '../../../web/test/helpers/used-by-many.js';
import { closeBoxesAfter } from './helpers/close-boxes.js';
import { PARTS } from './helpers/drawn-as-counted.js';
import {
  DIMMED,
  DIMMED_WORDS,
  FILLED_BEHIND_WORDS,
  FILLED_OTHERWISE,
  FRAMED,
  MAIN_BUTTONS,
  ALL_ON,
  contrastOfDrawn,
  drawnColors,
  type Drawn,
  type DrawnColors,
} from './helpers/drawn-colors.js';
import {
  answerWith,
  button,
  closeChanges,
  HIGH,
  nextFrames,
  openChange,
  pressTool,
  showMapOf,
  showStoriesOf,
  type OpenChange,
} from './helpers/open-change.js';
import { pixelsOf } from './helpers/picture.js';

/** What the command serves; the tests give the page the data of made-up changes. */
let served: OpenChange;

test.beforeAll(async () => {
  served = await openChange('signature-change');
});

test.afterAll(closeChanges);

const HIDDEN = '\u200b';
const WRITTEN_OUT = '\\u{200b}';

/** With code among the gaps that can be opened, and a character in it that is written out. */
function changeWithLostCode(): ReviewPackage {
  const { walkthrough, ...rest } = smallChange();
  const lost = markedFile('src/lost.ts', [`-lost(${HIDDEN});`]);

  return {
    ...rest,
    walkthrough: {
      ...walkthrough,
      unclassifiedChanges: [modified(symbolAt('src/lost.ts', 'lost'), lost.hunk())],
    },
  };
}

const VIEWS = [
  { change: smallChange, section: 'overview', presses: [] },
  {
    change: smallChange,
    section: 'map',
    presses: [
      'Stories',
      'Detailed',
      'Path of story 1',
      'Clear the path',
      /^Callers not updated \(/,
      /^pay, /,
      'Side by side',
      'Reviewed',
      'line 3: pay references log',
      /^Circular dependency: /,
      'Close all',
    ],
  },
  {
    change: changeInFolders,
    section: 'map',
    presses: [
      'Folders',
      'Close all',
      'Uses src/lib: 2 links',
      'Used src/money: 1 old link',
      'Clear the path',
      /^Gap \(/,
    ],
  },
  {
    change: everyKind,
    section: 'map',
    presses: [
      'Files',
      /^src\/settle\.ts, /,
      'Next, and mark as reviewed',
      'View',
      'Detailed',
      /^Open /,
      /^Reviewed: src/,
    ],
  },
  { change: everyFile, section: 'map', presses: ['Files', 'Detailed'] },
  {
    change: aroundAPick,
    section: 'map',
    presses: ['Files', /^p1$/, /^src\/p\.ts, /, 'line 3: p1 references b3', 'Clear'],
  },
  { change: () => linesOfEachKind(1), section: 'map', presses: ['Files'] },
  { change: usedByMany, section: 'map', presses: ['Files', /lines behind boxes$/] },
  { change: changeWithLostCode, section: 'gaps', presses: ['lost'] },
];

const COLOR_SCHEMES = ['light', 'dark'] as const;

async function lookAround(
  page: Page,
  look: (drawn: DrawnColors, where: string) => void,
): Promise<void> {
  await page.setViewportSize(HIGH);

  for (const colorScheme of COLOR_SCHEMES) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });

    for (const { change, section, presses } of VIEWS) {
      await page.goto('about:blank');
      await page.unrouteAll();
      await answerWith(page, change());
      await page.goto(`${served.address}#${section}`);
      await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();

      if (section === 'map') {
        await expect(
          page.locator(`${PARTS.card}, ${PARTS.box}, ${PARTS.group}`).first(),
        ).toBeVisible();
      }

      await nextFrames(page);
      look(await drawnColors(page), `${colorScheme}, ${section}`);

      for (const press of presses) {
        await pressTool(page, press);

        await closeBoxesAfter(page, press);
        await nextFrames(page);
        look(await drawnColors(page), `${colorScheme}, ${section} after “${String(press)}”`);
      }
    }
  }
}

function tooWeak(drawn: readonly Drawn[], least: number, where: string): string[] {
  return drawn.flatMap((one) => {
    const ratio = contrastOfDrawn(one);

    return ratio >= least ? [] : [`${where}: “${one.what}” has ${ratio.toFixed(2)} to 1`];
  });
}

test('what can be pressed has a frame that can be seen, in light and in dark', async ({ page }) => {
  const wrong: string[] = [];
  const seen = new Set<string>();

  await lookAround(page, ({ frames }, where) => {
    const pressable = frames.filter(({ isDimmed }) => !isDimmed);

    wrong.push(...tooWeak(pressable, 3, where));
    pressable.forEach(({ looks }) => {
      looks.forEach((each) => seen.add(each));
    });
  });

  expect({ wrong, neverSeen: FRAMED.filter((each) => !seen.has(each)) }).toEqual({
    wrong: [],
    neverSeen: [],
  });
});

/** One picture of the whole page would give the map another size for a moment, and the map may slide. */
async function windowsOf(page: Page): Promise<[Buffer, Buffer]> {
  const top = await page.screenshot();
  const leftOut = await page.evaluate(() => {
    const { scrollHeight, clientHeight } = document.documentElement;

    window.scrollTo(0, scrollHeight);

    return scrollHeight - 2 * clientHeight;
  });

  expect(leftOut).toBeLessThanOrEqual(0);
  await nextFrames(page);

  return [top, await page.screenshot()];
}

/** The browser may draw the edge of a curve a little differently when only a part is drawn again. */
const UNSEEN_PIXELS = 50;

async function looksLike(reader: Page, one: Buffer, other: Buffer): Promise<boolean> {
  const pictures = [await pixelsOf(reader, one), await pixelsOf(reader, other)] as const;
  const different = await reader.evaluate(([one, other]) => {
    const [left, right] = [one, other].map(({ data }) => new Uint32Array(data.buffer));

    return left?.length === right?.length
      ? left?.reduce((count, pixel, at) => count + (pixel === right?.[at] ? 0 : 1), 0)
      : undefined;
  }, pictures);

  return different !== undefined && different <= UNSEEN_PIXELS;
}

test('the theme that is chosen in “View” looks like that of a system that asks for it', async ({
  page,
  context,
}) => {
  const reader = await context.newPage();

  await page.bringToFront();

  const picturesWith = async (
    colorScheme: 'light' | 'dark',
    theme: string,
  ): Promise<[Buffer, Buffer]> => {
    await page.goto('about:blank');
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await showMapOf(page, served, everyKind());
    await button(page, /^src\/settle\.ts, /).click();
    await pressTool(page, theme);
    await nextFrames(page);

    return windowsOf(page);
  };

  const schemeOfPage = (): Promise<string> =>
    page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);

  const lookAlike = async (
    some: readonly [Buffer, Buffer],
    others: readonly [Buffer, Buffer],
  ): Promise<boolean[]> => [
    await looksLike(reader, some[0], others[0]),
    await looksLike(reader, some[1], others[1]),
  ];

  await page.setViewportSize(HIGH);

  const light = await picturesWith('light', 'System');
  const dark = await picturesWith('dark', 'System');

  expect(await lookAlike(light, dark)).toEqual([false, false]);
  expect(await lookAlike(dark, await picturesWith('light', 'Dark'))).toEqual([true, true]);
  expect(await schemeOfPage()).toBe('dark');
  expect(await lookAlike(light, await picturesWith('dark', 'Light'))).toEqual([true, true]);
  expect(await schemeOfPage()).toBe('light');
});

test('high contrast colors count over a theme that was chosen before', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, served, smallChange());
  await pressTool(page, 'Dark');
  await page.emulateMedia({ forcedColors: 'active' });

  const values = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);

    return ['--bg', '--ink', '--strength-glow'].map((name) => style.getPropertyValue(name));
  });

  expect(values).toEqual(['Canvas', 'CanvasText', '0']);
});

function framesOf(found: Locator): Promise<string[]> {
  return found.evaluateAll((all) => [
    ...new Set(all.map((each) => getComputedStyle(each).borderTopColor)),
  ]);
}

/** Beside the titles of boxes. */
function colorsOfArrows(boxes: Element[]): string[] {
  return boxes.map(
    (box) => getComputedStyle(box.querySelector('h2 button') ?? box, '::before').borderBottomColor,
  );
}

test('a frame says what a path and “Show only” leave out, on the map and in the legend', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showStoriesOf(page, served, everyKind());

  const map = page.getByRole('main');

  await expect(map.locator(PARTS.card).first()).toBeVisible();

  const [plain] = await framesOf(map.locator(PARTS.card));
  const dimmed = map.locator(DIMMED);

  await button(page, /^Callers not updated \(/).click();

  const [quiet, ...otherQuiet] = await framesOf(dimmed);
  const [found, ...otherFound] = await framesOf(map.locator(`${PARTS.card}[data-has-fact="true"]`));

  expect(await dimmed.count()).toBeGreaterThan(
    await map.locator(PARTS.box).locator(DIMMED).count(),
  );
  expect([otherQuiet, otherFound]).toEqual([[], []]);
  expect(new Set([plain, quiet, found]).size).toBe(3);

  await button(page, 'Path of story 1').press('Enter');

  const lit = map.locator(`${PARTS.card}[data-is-on-path="true"]`);
  const frames = await framesOf(lit);

  expect(
    await framesOf(map.locator('[data-is-on-path="false"]:not([data-has-fact="true"])')),
  ).toEqual([quiet]);
  expect(await lit.and(page.locator('[data-has-fact="true"]')).count()).toBeGreaterThan(0);
  expect(frames).toHaveLength(1);
  expect(frames).not.toContain(found);
});

test('a closed box that is left out has the frame that the legend shows for it', async ({
  page,
}) => {
  await page.setViewportSize(HIGH);
  await showStoriesOf(page, served, everyKind());
  await button(page, 'Close all').click();

  const boxes = page.locator(PARTS.box);
  const inTheLegend = page.getByRole('main').locator(`${DIMMED}:not(${PARTS.box})`);

  await expect(boxes.first()).toHaveAttribute('data-open', 'false');

  const [plain] = await framesOf(boxes);

  await button(page, /^Callers not updated \(/).click();

  const quiet = await framesOf(inTheLegend);

  expect(quiet).toHaveLength(1);
  expect(quiet).not.toContain(plain);
  expect(await framesOf(boxes.and(page.locator('[data-has-fact="false"]')))).toEqual(quiet);

  await button(page, /^Callers not updated \(/).click();
  await button(page, 'Path of story 1').click();

  expect(await framesOf(boxes.and(page.locator('[data-is-on-path="false"]')))).toEqual(quiet);
});

test('only the main button is blue, and all that is on has the color of words', async ({
  page,
}) => {
  const seen = new Set<string>();
  const wrong: string[] = [];

  await lookAround(page, ({ words, fills }, where) => {
    for (const { what, looks, behind } of words) {
      const isOn = ALL_ON.some((each) => looks.includes(each));
      const ground = behind.at(-1);
      const isRight = isOn
        ? isDeepStrictEqual(ground, fills.ink)
        : isDeepStrictEqual(ground, fills.path) ===
          MAIN_BUTTONS.some((each) => looks.includes(each));

      if (!isRight && !FILLED_OTHERWISE.some((each) => looks.includes(each))) {
        wrong.push(`${where}: “${what}”`);
      }

      looks.forEach((each) => seen.add(each));
    }
  });

  expect({
    wrong,
    neverSeen: [...MAIN_BUTTONS, ...ALL_ON].filter((each) => !seen.has(each)),
  }).toEqual({
    wrong: [],
    neverSeen: [],
  });
});

test('every word and sign can be read in high contrast colors', async ({ page }) => {
  const wrong: string[] = [];
  const seen = new Set<string>();

  await page.emulateMedia({ forcedColors: 'active' });
  await lookAround(page, ({ words }, where) => {
    wrong.push(...tooWeak(words, 4.5, where));
    words.forEach(({ looks, what }) => {
      [...looks, what].forEach((each) => seen.add(each));
    });
  });

  expect({
    wrong,
    neverSeen: [...FILLED_BEHIND_WORDS, WRITTEN_OUT].filter((each) => !seen.has(each)),
  }).toEqual({ wrong: [], neverSeen: [] });
});

test('every word of what is dimmed is gray in high contrast colors', async ({ page }) => {
  const wrong: string[] = [];
  const seen = new Set<string>();

  await page.emulateMedia({ forcedColors: 'active' });
  await lookAround(page, ({ words, system }, where) => {
    const dimmed = words.filter(({ isDimmed, looks }) => isDimmed && !looks.includes(PARTS.tick));

    dimmed.forEach(({ what, color, looks }) => {
      wrong.push(...(isDeepStrictEqual(color, system.GrayText) ? [] : [`${where}: “${what}”`]));
      looks.forEach((each) => seen.add(each));
    });
  });

  expect({ wrong, neverSeen: DIMMED_WORDS.filter((each) => !seen.has(each)) }).toEqual({
    wrong: [],
    neverSeen: [],
  });
});

test('a line has the color of words in high contrast colors, and on a path that of a selection', async ({
  page,
}) => {
  const wrong: string[] = [];
  const seen = new Set<string>();
  const seenBetweenBoxes = new Set<string | undefined>();

  await page.emulateMedia({ forcedColors: 'active' });
  await lookAround(page, ({ lines, system }, where) => {
    for (const { what, color, isOnPath, strength, betweenBoxes } of lines) {
      const name = isOnPath ? 'Highlight' : 'CanvasText';
      const isRight = isDeepStrictEqual(color, system[name]) && strength > 0;

      wrong.push(...(isRight ? [] : [`${where}: ${what}`]));
      seen.add(name);
      seenBetweenBoxes.add(betweenBoxes && kindOfLine(betweenBoxes));
    }
  });

  expect({ wrong, seen: [...seen].sort() }).toEqual({
    wrong: [],
    seen: ['CanvasText', 'Highlight'],
  });
  expect(KINDS_OF_LINE.filter((kind) => !seenBetweenBoxes.has(kind))).toEqual([]);
});

test('the dot of a dimmed card is as gray as its words in high contrast colors', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.setViewportSize(HIGH);
  await showStoriesOf(page, served, smallChange());
  await button(page, /^Callers not updated \(/).click();

  const dots = await page.locator(`${PARTS.card}${DIMMED}:has(${PARTS.dot})`).evaluateAll(
    (cards, dotOfCard) =>
      cards.map((card) => {
        const { borderTopWidth, borderTopColor, backgroundColor } = getComputedStyle(
          card.querySelector(dotOfCard) ?? card,
        );
        const isRing = borderTopWidth !== '0px';

        return {
          isRing,
          isGray: getComputedStyle(card).color === (isRing ? borderTopColor : backgroundColor),
        };
      }),
    PARTS.dot,
  );

  expect(dots.filter(({ isGray }) => !isGray)).toEqual([]);
  expect(new Set(dots.map(({ isRing }) => isRing)).size).toBe(2);
});

test('a closed box that a path leaves out says so in high contrast colors, also when it is found', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.setViewportSize(HIGH);
  await showMapOf(page, served, changeInFolders());
  await pressTool(page, 'Folders');
  await button(page, 'Close all').click();
  await button(page, /^Gap \(/).click();
  await button(page, 'Uses src/lib: 2 links').click();

  const boxes = page.locator(PARTS.box);
  const left = boxes.and(page.locator('[data-is-on-path="false"]'));
  const lit = await framesOf(boxes.and(page.locator('[data-is-on-path="true"]')));
  const found = await framesOf(left.and(page.locator('[data-has-fact="true"]')));
  const gray = await left.evaluateAll((all) => all.map((each) => getComputedStyle(each).color));

  expect([lit.length, found.length, new Set(gray).size]).toEqual([1, 1, 1]);
  expect(new Set([...lit, ...found, ...gray]).size).toBe(3);
  expect(await left.evaluateAll(colorsOfArrows)).toEqual(gray);
});

test('an open card that a path leaves out has the frame of the others there in high contrast colors', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.setViewportSize(HIGH);
  await showStoriesOf(page, served, smallChange());
  await button(page, /^refund/).click();
  await button(page, 'Path of story 1').click();

  const open = page.locator(`${PARTS.card}[aria-current][data-is-on-path="false"]`);

  await expect(open).toHaveCount(1);
  expect(await framesOf(open)).toEqual(
    await framesOf(page.locator(`${PARTS.card}[data-is-on-path="false"]:not([aria-current])`)),
  );
});
