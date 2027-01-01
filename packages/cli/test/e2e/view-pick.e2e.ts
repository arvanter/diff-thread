/// <reference lib="dom" />
import { AxeBuilder } from '@axe-core/playwright';
import type { ReviewPackage } from '@diffthread/core/types';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { aroundAPick } from '../../../web/test/helpers/around-a-pick.js';
import { everyKind } from '../../../web/test/helpers/every-kind.js';
import { codeAt, linked } from '../../../web/test/helpers/made-up-change.js';
import { mapByFolderReview } from '../../../web/test/helpers/map-by-folder-change.js';
import { SHARED_PARTS } from '../../../web/test/helpers/parts.js';
import { renamed } from '../../../web/test/helpers/renamed.js';
import { fullStep, modified, packageOf, story } from '../../../web/test/helpers/review-package.js';
import { usedByMany } from '../../../web/test/helpers/used-by-many.js';
import { closeBoxes } from './helpers/close-boxes.js';
import { nearestTo } from './helpers/colors-in-picture.js';
import { colorNamed, strengthOf } from './helpers/computed.js';
import { middleOfLine } from './helpers/middle-of-line.js';
import {
  boxOf,
  button,
  closeChanges,
  HIGH,
  mapOf,
  mapRowOf,
  nextFrames,
  openChange,
  openView,
  panelOf,
  pressShimmer,
  pressTool,
  showMapOf,
  statusOf,
  type OpenChange,
} from './helpers/open-change.js';
import { isFocusInSight } from './helpers/focus-in-sight.js';
import { moveOf } from './helpers/move-of.js';
import { startsClosed } from './helpers/starts-closed.js';
import { tabTo } from './helpers/tab-to.js';

/** What the command serves; the tests give the page the data of a made-up change. */
let served: OpenChange;

test.beforeAll(async () => {
  served = await openChange('signature-change');
});

test.afterAll(closeChanges);

const {
  file,
  frameOfLine,
  glow,
  group,
  light,
  lineOfBoxes,
  lineThatStandsOut,
  lineWithFocus,
  viewport,
  wordsOnLine,
} = SHARED_PARTS;

/** Room for all of the map beside the code. */
const WIDE = { width: 1800, height: 900 };

const OLD_LINE = `${lineOfBoxes}[data-old-use="true"] > path`;

async function showBoxes(page: Page): Promise<void> {
  await page.setViewportSize(HIGH);
  await page.goto('about:blank');
  await showMapOf(page, served, startsClosed(aroundAPick(), 'src/b.ts'));
  await expect(page.locator(group).first()).toBeVisible();
}

const picksOn = (page: Page): { what: string; press: Locator; framed: Locator }[] => {
  const box = page.locator(`${group}[aria-label^="Group p1, "]`);
  const oneFile = button(page, /^src\/p\.ts, /);

  return [
    { what: 'box', press: box.getByRole('button').first(), framed: box },
    { what: 'file', press: oneFile, framed: oneFile },
  ];
};

/** On the map, each box, each file, and each word in them, in the 64ths of a pixel of a browser. */
function placesOn(page: Page): Promise<number[][]> {
  return page.locator(`${group}, ${file}`).evaluateAll((all, moving) => {
    const start = document.querySelector(moving)?.getBoundingClientRect() ?? new DOMRect();

    return all.flatMap((each) => {
      const texts = document.createTreeWalker(each, NodeFilter.SHOW_TEXT);
      const words = document.createRange();
      const places = [each.getBoundingClientRect()];

      while (texts.nextNode() !== null) {
        if (texts.currentNode.parentElement?.closest('[aria-hidden="true"]') === null) {
          words.selectNodeContents(texts.currentNode);
          places.push(words.getBoundingClientRect());
        }
      }

      return places.map(({ x, y, width, height }) =>
        [x - start.x, y - start.y, width, height].map((one) => Math.round(one * 64) / 64),
      );
    });
  }, viewport);
}

/** The frame of a pick, and the thin line in it that only the keyboard shows. */
function framesOf(framed: Locator): Promise<{ frame: string[]; hasThinLine: boolean }> {
  return framed.evaluate((element) => {
    const { outlineColor, outlineOffset, outlineStyle, outlineWidth } = getComputedStyle(element);
    const { borderTopWidth } = getComputedStyle(element, '::after');

    return {
      frame: [outlineColor, outlineOffset, outlineStyle, outlineWidth],
      hasThinLine: parseFloat(borderTopWidth) > 0,
    };
  });
}

test('a pick moves nothing on the map, from the press to the pick and on', async ({ page }) => {
  for (const index of [0, 1]) {
    await showBoxes(page);

    const { what, press, framed } = picksOn(page)[index] ?? {};

    if (press === undefined || framed === undefined) {
      throw new Error('There is nothing to pick.');
    }

    const [before, top] = [await placesOn(page), (await boxOf(mapOf(page))).y];
    const { x, y, width, height } = await boxOf(press);

    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();

    const held = await framesOf(framed);

    expect(await placesOn(page), `${String(what)}, held down`).toEqual(before);

    await page.mouse.up();
    await expect(framed).toHaveAttribute('data-is-picked', 'true');
    await nextFrames(page);

    expect(await placesOn(page), `${String(what)}, picked`).toEqual(before);
    expect((await boxOf(mapOf(page))).y).toBe(top);
    expect(held.frame.at(-1)).toBe('3px');
    expect(await framesOf(framed)).toEqual({ frame: held.frame, hasThinLine: false });

    await button(page, 'Clear').click();
    await tabTo(page, press, what === 'box' ? 'Tab' : 'Shift+Tab');

    expect(await framesOf(framed)).toEqual({ frame: held.frame, hasThinLine: true });

    await page.keyboard.press('Enter');
    await expect(framed).toHaveAttribute('data-is-picked', 'true');

    await expect(what === 'box' ? press : panelOf(page).getByRole('heading').first()).toBeFocused();
    expect(await framesOf(framed), `${String(what)}, with the keyboard`).toEqual({
      frame: held.frame,
      hasThinLine: what === 'box',
    });
    expect(await placesOn(page), `${String(what)}, with the keyboard`).toEqual(before);
  }
});

test('what is picked, and what is picked next, stays where it is in the window', async ({
  page,
}) => {
  for (const width of [1440, 1000]) {
    await showBoxes(page);
    await page.setViewportSize({ width, height: 900 });

    const map = mapOf(page);
    const frame = await boxOf(map);
    const [first, next] = [button(page, /^src\/p\.ts, /), button(page, /^src\/u\.ts, /)];
    const box = page.locator(`${group}[aria-label^="Group o1, "]`).getByRole('button').first();

    await box.click();
    expect(await boxOf(map), `${String(width)}, a box`).toEqual(frame);
    await button(page, 'Clear').click();
    expect(await boxOf(map), `${String(width)}, let go`).toEqual(frame);

    await first.click();
    await expect(panelOf(page).getByRole('heading').first()).toBeFocused();
    await nextFrames(page);

    const beside = await boxOf(map);
    const { x, width: wide } = await boxOf(next);
    const isCut = Math.round(x + wide - beside.x - 20);

    await page.mouse.move(beside.x + beside.width / 2, beside.y + beside.height - 8);
    await page.mouse.wheel(isCut, 0);
    await nextFrames(page);

    const cut = await boxOf(next);

    expect(cut.x).toBeLessThan(beside.x);
    expect(cut.x + cut.width).toBeGreaterThan(beside.x);

    await page.mouse.click(cut.x + cut.width - 6, cut.y + cut.height / 2);
    await expect(next).toHaveAttribute('data-is-picked', 'true');
    await nextFrames(page);

    expect(await boxOf(next), `${String(width)}, the next file`).toEqual(cut);
    expect(await boxOf(map), `${String(width)}, the next file`).toEqual(beside);

    await button(page, 'Clear').click();
    await nextFrames(page);

    expect(await boxOf(next), `${String(width)}, let go again`).toEqual(cut);
    expect(await boxOf(map), `${String(width)}, let go again`).toEqual(beside);
  }
});

test('at the end of the page a pick and letting go leave the map where it is', async ({ page }) => {
  await showBoxes(page);

  for (const width of [1440, 1000, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await nextFrames(page);

    const scrollToEnd = (): Promise<void> =>
      page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
      });

    const titleOf = (name: string): Locator =>
      page.locator(`${group}[aria-label^="Group ${name}, "]`).getByRole('button').first();

    const pressOnMap = (stop: Locator): Promise<void> =>
      stop.evaluate((element) => {
        element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      });

    await scrollToEnd();

    const before = await boxOf(mapOf(page));

    await pressOnMap(titleOf('p1'));
    await expect(statusOf(page)).toContainText('p1: referenced by 3');
    expect(await boxOf(mapOf(page)), `${String(width)}, picked`).toEqual(before);

    await scrollToEnd();

    const atEnd = await boxOf(mapOf(page));

    await pressOnMap(titleOf('o1'));
    await expect(statusOf(page)).toContainText('o1: ');
    expect(await boxOf(mapOf(page)), `${String(width)}, another`).toEqual(atEnd);

    await pressOnMap(button(page, 'Clear'));
    await expect(statusOf(page)).not.toContainText('o1: ');
    await nextFrames(page);
    expect(await boxOf(mapOf(page)), `${String(width)}, let go`).toEqual(atEnd);
  }
});

test('a pick, letting go, and opening and closing code leave the legend where it is', async ({
  page,
}) => {
  await showBoxes(page);

  const legend = page.getByRole('region', { name: 'What the marks mean' });

  const partsOf = (): Promise<string[]> =>
    legend.evaluate((section) => {
      const start = section.getBoundingClientRect();

      return Array.from(section.querySelectorAll('li, p'), (part) => {
        const { x, y, width, height } = part.getBoundingClientRect();

        return `${part.textContent}: ${[x - start.x, y - start.y, width, height].map(Math.round).join(' ')}`;
      });
    });

  for (const width of [1440, 1000, 375]) {
    await page.setViewportSize({ width, height: 1600 });
    await nextFrames(page);

    const before = await partsOf();

    const expectBefore = async (step: string): Promise<void> => {
      expect(await partsOf(), `${String(width)}, ${step}`).toEqual(expect.arrayContaining(before));
    };

    await button(page, /^p1$/).click();
    await expect(legend).toContainText('Referenced by');
    await expectBefore('a box');

    await button(page, /^src\/p\.ts, /).click();
    await expect(panelOf(page)).toBeVisible();
    await expectBefore('a file');

    const withCode = await partsOf();

    await page.keyboard.press('Escape');
    await expect(panelOf(page)).toBeHidden();
    expect(await partsOf(), `${String(width)}, code closed`).toEqual(withCode);

    await button(page, /^src\/p\.ts, /).click();
    await panelOf(page)
      .getByRole('button', { name: /^line \d+: .* references / })
      .first()
      .click();
    await expect(legend).not.toContainText('Referenced by');
    await expectBefore('a link');

    await button(page, 'Clear').click();
    await expect(statusOf(page)).not.toContainText('Clear');
    expect(await partsOf(), `${String(width)}, let go`).toEqual(before);

    await page.keyboard.press('Escape');
  }
});

test('a double click on a file leaves the focus in its code', async ({ page }) => {
  await showBoxes(page);

  const { x, y, width, height } = await boxOf(button(page, /^src\/u\.ts, /));

  await page.mouse.dblclick(x + width / 2, y + height / 2);
  await nextFrames(page);

  await expect(panelOf(page).getByRole('heading').first()).toBeFocused();
  await expect(statusOf(page)).toContainText('u.ts: ');
});

test('the bar keeps its height with a pick, also in a narrow window', async ({ page }) => {
  await showBoxes(page);

  for (const width of [1320, 1000, 800, 600, 375]) {
    await page.setViewportSize({ width, height: 1600 });
    await nextFrames(page);

    const before = await boxOf(mapOf(page));

    await button(page, /^p1$/).click();
    await expect(statusOf(page)).toContainText('p1: referenced by 3, references at least 5');

    expect((await boxOf(mapOf(page))).y, String(width)).toBe(before.y);

    await button(page, 'Clear').click();
  }
});

test('the row shows all of its two numbers at their longest, at the same height', async ({
  page,
}) => {
  const makeLongest = (counts: (HTMLElement | SVGElement)[]): void => {
    counts.forEach((count) => {
      const [first, ...others] = Array.from(count.childNodes).filter(
        (each) => each instanceof Text,
      );

      others.forEach((each) => {
        each.data = '';
      });

      if (first !== undefined) {
        first.data = '1,106+';
      }
    });
  };

  await showBoxes(page);

  for (const width of [1320, 900, 880, 760, 600, 480, 375]) {
    await page.setViewportSize({ width, height: 1600 });
    await nextFrames(page);

    const before = await boxOf(mapOf(page));

    await button(page, /^p1$/).click();

    const counts = mapRowOf(page).locator(SHARED_PARTS.pickCount);

    await expect(counts).toHaveCount(2);
    await counts.evaluateAll(makeLongest);

    for (const count of await counts.all()) {
      expect(await isWholeInRow(count), String(width)).toBe(true);
    }

    expect((await boxOf(mapOf(page))).y, String(width)).toBe(before.y);

    await button(page, 'Clear').click();
  }
});

/** Whether the row cuts nothing of it, and nothing in the row covers it. */
function isWholeInRow(part: Locator): Promise<boolean> {
  return part.evaluate((element, row) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const around = element.closest(row)?.getBoundingClientRect() ?? new DOMRect();
    const isInside =
      left >= around.left && right <= around.right && top >= around.top && bottom <= around.bottom;

    return (
      isInside &&
      element.scrollWidth <= element.clientWidth &&
      [left + 1, right - 1].every((x) => {
        const there = document.elementFromPoint(x, (top + bottom) / 2);

        return there !== null && (element.contains(there) || there.contains(element));
      })
    );
  }, SHARED_PARTS.mapRow);
}

test('the name of a pick is whole where there is room for it', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, served, everyKind());
  await closeBoxes(page);
  await button(page, /^src\/settle\.ts, /).click();

  const name = statusOf(page).locator('[title]');

  await expect(name).toHaveText('settle.ts');
  expect(await name.evaluate(({ clientWidth, scrollWidth }) => scrollWidth - clientWidth)).toBe(0);
});

test('a drag on the name of a box moves the map, and picks nothing', async ({ page }) => {
  await showBoxes(page);

  const title = button(page, /^p1$/);
  const { x, y, width, height } = await boxOf(title);

  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + 60, y + height / 2 + 30, { steps: 5 });
  await page.mouse.up();
  await nextFrames(page);

  expect((await boxOf(title)).x).toBeGreaterThan(x + 30);
  await expect(page.locator('[data-is-picked="true"]')).toHaveCount(0);
  await expect(statusOf(page)).toBeEmpty();
});

test('a line of the old code only is red until something is picked, and after it', async ({
  page,
}) => {
  await showBoxes(page);

  const colors = (): Promise<string[]> =>
    mapOf(page)
      .locator(OLD_LINE)
      .evaluateAll((parts) => [
        ...new Set(
          parts
            .map((part) => getComputedStyle(part))
            .map(({ fill, stroke }) => (stroke === 'none' ? fill : stroke)),
        ),
      ]);
  const red = await colors();

  expect(red).toHaveLength(1);

  for (const name of [/^p1$/, /^w1$/]) {
    await button(page, name).click();
    await expect(statusOf(page)).not.toBeEmpty();

    const picked = await colors();

    expect(picked).toHaveLength(1);
    expect(picked).not.toEqual(red);

    await button(page, 'Clear').click();
    await expect(statusOf(page)).toBeEmpty();
    expect(await colors()).toEqual(red);
  }
});

test('the words on lines lie on no box and on no other words, and the glow below the lines', async ({
  page,
}) => {
  await showBoxes(page);
  await button(page, /^p1$/).click();
  await expect(page.locator(wordsOnLine).first()).toBeVisible();

  const found = await mapOf(page).evaluate(
    (map, parts) => {
      const placesOf = (part: string): DOMRect[] =>
        Array.from(map.querySelectorAll(part), (each) => each.getBoundingClientRect());
      const [words, boxes] = [placesOf(parts.wordsOnLine), placesOf(parts.group)];
      const meet = (one: DOMRect, other: DOMRect): boolean =>
        Math.min(one.right, other.right) - Math.max(one.left, other.left) > 0.5 &&
        Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > 0.5;
      const layers = [parts.glow, 'svg.story-lines', parts.group].map((part) =>
        map.querySelector(part),
      );

      return {
        words: words.length,
        onBoxes: words.filter((one) => boxes.some((box) => meet(one, box))).length,
        onWords: words.filter((one, index) =>
          words.slice(index + 1).some((other) => meet(one, other)),
        ).length,
        levels: layers.map((each) => each && getComputedStyle(each).zIndex),
        isGlowFirst: layers.every(
          (each, index) =>
            index === 0 ||
            (each !== null &&
              ((layers[index - 1]?.compareDocumentPosition(each) ?? 0) &
                Node.DOCUMENT_POSITION_FOLLOWING) >
                0),
        ),
      };
    },
    { glow, group, wordsOnLine },
  );

  expect(found).toEqual({
    words: 4,
    onBoxes: 0,
    onWords: 0,
    levels: ['auto', 'auto', 'auto'],
    isGlowFirst: true,
  });
});

function runningAnimations(page: Page): Promise<number> {
  return page.evaluate(
    () => document.getAnimations().filter(({ playState }) => playState === 'running').length,
  );
}

test('the light moves over a pick until the button stops it, and moves nothing else', async ({
  page,
}) => {
  for (const index of [0, 1]) {
    await showBoxes(page);

    const { what, press } = picksOn(page)[index] ?? {};
    const before = await placesOn(page);

    expect(await runningAnimations(page)).toBe(0);

    await press?.click();
    await expect(page.locator(light)).toHaveCount(3);
    expect(await runningAnimations(page), what).toBeGreaterThan(20);

    for (const wait of [0, 700, 700]) {
      await page.waitForTimeout(wait);
      expect(await placesOn(page), `${String(what)}, with the light`).toEqual(before);
    }

    await pressShimmer(page);
    await expect(page.locator(light)).toHaveCount(0);
    expect(await runningAnimations(page), what).toBe(0);
    expect(await placesOn(page), `${String(what)}, without it`).toEqual(before);
  }
});

test('the light lies right on what is picked, and lets a press through', async ({ page }) => {
  for (const index of [0, 1]) {
    await showBoxes(page);

    const { press, framed } = picksOn(page)[index] ?? {};

    if (press === undefined || framed === undefined) {
      throw new Error('There is nothing to pick.');
    }

    await press.click();
    await expect(page.locator(light)).toHaveCount(3);
    await nextFrames(page);

    expect(await boxOf(page.locator('[data-light="frames"] > div').first())).toEqual(
      await boxOf(framed),
    );

    await button(page, /^src\/u\.ts, /).click();
    await expect(statusOf(page)).toContainText('u.ts: ');
  }
});

test('the light is out while the map is zoomed, and the pick and the row above the map stay', async ({
  page,
}) => {
  await showBoxes(page);

  const { press, framed } = picksOn(page)[0] ?? {};

  if (press === undefined || framed === undefined) {
    throw new Error('There is nothing to pick.');
  }

  const around = async (): Promise<unknown[]> => [
    await framesOf(framed),
    await page.locator(glow).count(),
    await statusOf(page).textContent(),
    await boxOf(mapOf(page)),
    await boxOf(mapRowOf(page)),
  ];

  await press.click();
  await expect(page.locator(light)).toHaveCount(3);

  const before = await around();
  const { width } = await boxOf(framed);

  const seen = await framed.evaluate(async (element, lights) => {
    const { x, y } = element.getBoundingClientRect();
    const counts: number[] = [];

    for (let step = 0; step < 20; step += 1) {
      element.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          clientX: x + 5,
          clientY: y + 5,
          deltaY: -4,
          ctrlKey: true,
        }),
      );
      await new Promise((resolve) => requestAnimationFrame(resolve));
      counts.push(document.querySelectorAll(lights).length, document.getAnimations().length);
    }

    return counts;
  }, light);

  expect(new Set(seen)).toEqual(new Set([0]));
  expect(await around()).toEqual(before);
  await expect(page.locator(light)).toHaveCount(3);
  expect(await runningAnimations(page)).toBeGreaterThan(20);
  expect((await boxOf(framed)).width).toBeGreaterThan(width);
  expect(await around()).toEqual(before);
});

test('the light is out from the first move of two fingers until they are lifted', async ({
  browser,
}) => {
  const context = await browser.newContext({ hasTouch: true });
  const page = await context.newPage();

  await showBoxes(page);
  await button(page, /^p1$/).click();
  await expect(page.locator(light)).toHaveCount(3);

  const { x, y, width } = await boxOf(mapOf(page));
  const [middle, down] = [x + width / 2, y + 60];
  const fingers = await context.newCDPSession(page);

  const touch = async (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    apart?: number,
  ): Promise<void> => {
    const touchPoints =
      apart === undefined
        ? []
        : [-apart, apart].map((aside, id) => ({ x: middle + aside, y: down, id }));

    await fingers.send('Input.dispatchTouchEvent', { type, touchPoints });
  };

  await touch('touchStart', 40);
  await touch('touchMove', 50);
  await touch('touchMove', 60);
  await expect(page.locator(light)).toHaveCount(0);
  await page.waitForTimeout(500);
  await expect(page.locator(light)).toHaveCount(0);
  await touch('touchEnd');
  await expect(page.locator(light)).toHaveCount(3);
  await context.close();
});

test('the light goes on while the map is dragged and scrolled', async ({ page }) => {
  await showBoxes(page);
  await button(page, /^p1$/).click();
  await expect(page.locator(light)).toHaveCount(3);

  const framed = page.locator(`${group}[aria-label^="Group p1, "]`);
  const starts = (): Promise<unknown[]> =>
    page.evaluate(() => document.getAnimations().map(({ startTime }) => startTime));
  const { x: before } = await boxOf(framed);
  const map = await boxOf(mapOf(page));
  const [x, y] = [map.x + 8, map.y + map.height / 2];

  await nextFrames(page);

  const atFirst = await starts();

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y, { steps: 4 });
  await page.mouse.up();
  await page.mouse.wheel(-30, 0);
  await page.mouse.wheel(-30, 0);
  await page.waitForTimeout(400);

  expect((await boxOf(framed)).x).toBeGreaterThan(before + 60);
  expect(atFirst.length).toBeGreaterThan(20);
  expect(await starts()).toEqual(atFirst);
});

test('a reader who asked for less motion sees no light, also when that changes on the way', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await showBoxes(page);
  await button(page, /^p1$/).click();
  await expect(page.locator(glow)).toHaveCount(1);
  await expect(page.locator(light)).toHaveCount(0);
  await expect((await openView(page)).getByRole('switch')).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect(await runningAnimations(page)).toBe(0);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator(light)).toHaveCount(3);
  await expect((await openView(page)).getByRole('switch')).toBeChecked();
  await page.keyboard.press('Escape');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator(light)).toHaveCount(0);
  expect(await runningAnimations(page)).toBe(0);
});

test('in high contrast colors a pick has no glow, and another frame than what is lit', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await showBoxes(page);

  for (const [index, { press, framed }] of picksOn(page).entries()) {
    await press.click();
    await expect(framed).toHaveAttribute('data-is-picked', 'true');

    const lit = page
      .locator(index === 0 ? group : file)
      .and(page.locator('[data-lit][data-is-further="false"]'))
      .first();
    const [color, , , width] = (await framesOf(framed)).frame;
    const ofLit = await lit.evaluate((element) => {
      const { borderTopColor, borderTopWidth } = getComputedStyle(element, '::after');

      return { color: borderTopColor, width: borderTopWidth };
    });
    const glows = await page
      .locator(glow)
      .evaluateAll((all) =>
        all.flatMap((each) =>
          ['::before', '::after'].map((part) => getComputedStyle(each, part).opacity),
        ),
      );

    expect(glows).toEqual(['0', '0']);
    expect(color).not.toBe(ofLit.color);
    expect([width, ofLit.width]).toEqual(['3px', '2px']);
  }
});

test('a box and a file that are picked are accessible, in light and dark', async ({ page }) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await showBoxes(page);

    for (const press of [/^p1$/, /^src\/p\.ts, /, 'line 3: p1 references b3']) {
      await button(page, press).click();

      const { violations } = await new AxeBuilder({ page }).analyze();

      expect({
        colorScheme,
        press,
        violations: violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]),
      }).toEqual({ colorScheme, press, violations: [] });
    }

    await expect(panelOf(page)).toBeVisible();
  }
});

/** Between `src/b.ts` and `src/p.ts`, with five links. */
const lineToPress = (page: Page): Locator => page.locator('.pressable-line').first();

/** The nearest place to the right of a line, or below it, that isn't for the line any more. */
function placeBeside(
  page: Page,
  from: { x: number; y: number },
): Promise<{ x: number; y: number; distance: number }> {
  return page.evaluate(({ x, y }) => {
    const line = document.elementFromPoint(x, y);

    for (let distance = 1; distance < 100; distance += 1) {
      for (const place of [
        { x: x + distance, y },
        { x, y: y + distance },
      ]) {
        if (document.elementFromPoint(place.x, place.y) !== line) {
          return { ...place, distance };
        }
      }
    }

    throw new Error('The line has no place beside it.');
  }, from);
}

async function zoomFarOut(page: Page): Promise<void> {
  while ((await page.locator('[data-is-tiny="true"]').count()) === 0) {
    await button(page, 'Zoom out').click();
    await nextFrames(page);
  }
}

test('a press right on a line lists its links, and one beside it does not', async ({ page }) => {
  for (const isFarOut of [false, true]) {
    await showBoxes(page);

    if (isFarOut) {
      await zoomFarOut(page);
    }

    const map = await boxOf(mapOf(page));
    const { x, y } = await middleOfLine(lineToPress(page));
    const beside = await placeBeside(page, { x, y });

    expect(beside.distance).toBeGreaterThanOrEqual(3);
    expect(beside.distance).toBeLessThanOrEqual(17);

    await page.mouse.click(beside.x, beside.y);
    await expect(panelOf(page)).toBeHidden();
    await expect(statusOf(page)).toBeEmpty();

    await page.mouse.click(x, y);

    await expect(panelOf(page).getByRole('heading', { level: 2 })).toHaveText('b3 and p1, 5 links');
    await expect(panelOf(page).getByRole('heading', { level: 2 })).toBeFocused();
    await expect(statusOf(page)).toHaveText('b3 and p1, 5 links');
    expect((await boxOf(mapOf(page))).y).toBe(map.y);
  }
});

test('a line and a link between two long names leave the bar and the map as they are', async ({
  page,
}) => {
  const [from, to] = [
    'aVeryLongNameOfAFunctionThatManyOthersUse',
    'AnotherQuiteLongNameOfAComponentInAFile',
  ];

  await showMapOf(
    page,
    served,
    ['b3', 'u1'].reduce(
      (change, name) => renamed(change, name, from),
      renamed(aroundAPick(), 'p1', to),
    ),
  );
  await closeBoxes(page);

  const heights = async (): Promise<number[][]> => {
    const all: number[][] = [];

    for (const width of [1440, 1040, 1039, 880, 879, 759, 479, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await nextFrames(page);

      const [bar, map] = [await boxOf(mapRowOf(page)), await boxOf(mapOf(page))];

      all.push([width, bar.height, map.y + (await page.evaluate(() => scrollY)), map.height]);
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await nextFrames(page);

    return all;
  };

  const before = await heights();

  for (const { index, says } of [
    { index: 0, says: `${from} and ${to}, 5 links` },
    { index: 1, says: `${from} references ${to}` },
  ]) {
    const { x, y } = await middleOfLine(page.locator('.pressable-line').nth(index));

    await page.mouse.click(x, y);
    await expect(statusOf(page)).toContainText(says);
    await panelOf(page).getByRole('button', { name: 'Close', exact: true }).click();
    await expect(statusOf(page)).toContainText(says);

    expect(await heights(), says).toEqual(before);
  }
});

test('where a line runs behind a box, a press is for the box', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, served, usedByMany());
  await closeBoxes(page);
  await expect(page.locator(group).first()).toBeVisible();
  await nextFrames(page);

  const found = await page.locator('.pressable-line').evaluateAll((lines, boxesOnMap) => {
    const boxes = Array.from(document.querySelectorAll(boxesOnMap), (box) =>
      box.getBoundingClientRect(),
    );
    const counts = { behind: 0, pressed: 0 };

    for (const line of lines as SVGPathElement[]) {
      const matrix = line.getScreenCTM() ?? new DOMMatrix();

      for (let at = 0; at < line.getTotalLength(); at += 2) {
        const { x, y } = DOMPoint.fromPoint(line.getPointAtLength(at)).matrixTransform(matrix);
        const isBehind = boxes.some(
          ({ left, right, top, bottom }) =>
            x > left + 1 && x < right - 1 && y > top + 1 && y < bottom - 1,
        );
        const there = document.elementFromPoint(x, y);

        if (isBehind && there !== null) {
          counts.behind += 1;
          counts.pressed += there.matches('.pressable-line') ? 1 : 0;
        }
      }
    }

    return counts;
  }, group);

  expect(found.behind).toBeGreaterThan(100);
  expect(found.pressed).toBe(0);
});

test('a press right on a line of a small map is not for the one beside it', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showMapOf(page, served, usedByMany(24));
  await closeBoxes(page);
  await expect(page.locator(group).first()).toBeVisible();
  await zoomFarOut(page);

  const found = await page.locator('.pressable-line').evaluateAll((all) => {
    const lines = all as SVGPathElement[];
    const counts = { sideBySide: 0, wrong: 0 };

    const isWithin = (line: SVGPathElement, distance: number, place: DOMPoint): boolean => {
      line.style.strokeWidth = `${String(2 * distance)}px`;

      const isThere = line.isPointInStroke(place);

      line.style.removeProperty('stroke-width');

      return isThere;
    };

    for (const line of lines) {
      const matrix = line.getScreenCTM() ?? new DOMMatrix();

      for (let at = 0; at < line.getTotalLength(); at += 6) {
        const place = DOMPoint.fromPoint(line.getPointAtLength(at));
        const { x, y } = place.matrixTransform(matrix);
        const pressed = document.elementFromPoint(x, y);
        const beside = lines.filter(
          (other) => isWithin(other, 12.5, place) && !isWithin(other, 11.5, place),
        );

        counts.sideBySide += beside.length;
        counts.wrong += beside.some((other) => other === pressed) ? 1 : 0;
      }
    }

    return counts;
  });

  expect(found.sideBySide).toBeGreaterThan(50);
  expect(found.wrong).toBe(0);
});

test('a second press of a double one on a line leaves the focus in the panel', async ({ page }) => {
  await showBoxes(page);

  const { x, y } = await middleOfLine(lineToPress(page));

  await page.mouse.dblclick(x, y);
  await nextFrames(page);

  await expect(panelOf(page).getByRole('heading', { level: 2 })).toHaveText('b3 and p1, 5 links');
  await expect(panelOf(page).getByRole('heading', { level: 2 })).toBeFocused();
});

test('a drag that starts on a line moves the map, and picks nothing', async ({ page }) => {
  await showBoxes(page);

  const box = page.locator(group).first();
  const before = await boxOf(box);
  const { x, y } = await middleOfLine(lineToPress(page));

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 30, { steps: 5 });
  await page.mouse.up();
  await nextFrames(page);

  expect((await boxOf(box)).x).toBeGreaterThan(before.x + 30);
  await expect(panelOf(page)).toBeHidden();
  await expect(statusOf(page)).toBeEmpty();
});

/** Of the line under the mouse, as it is drawn above the others. */
const standing = (page: Page): Locator =>
  page.locator(`${lineThatStandsOut} ${lineOfBoxes} > path`).first();

const lineWith = (page: Page, kind: string): Locator =>
  page.locator(`g[data-strength] > ${lineOfBoxes}${kind} > path:first-child`).first();

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the mouse makes the faintest line the strongest one, in ${colorScheme} colors`, async ({
    page,
    context,
  }) => {
    const reader = await context.newPage();

    await page.emulateMedia({ colorScheme });
    await showBoxes(page);
    await page.setViewportSize(WIDE);
    await button(page, /^src\/n\.ts, /).click();
    await expect(panelOf(page)).toBeVisible();
    await button(page, 'Whole map').click();
    await nextFrames(page);

    for (const kind of [
      '[data-old-use="false"][data-is-through="false"]',
      '[data-is-through="true"]',
      '[data-old-use="true"]',
    ]) {
      const line = lineWith(page, `${kind}[data-is-dimmed="true"]`);
      const { x, y } = await middleOfLine(line);
      const around = { x: x - 12, y: y - 12, width: 24, height: 24 };

      await page.mouse.move(2, 2);
      await expect(standing(page)).toHaveCount(0);

      const before = await page.screenshot({ clip: around });

      await page.mouse.move(x, y);
      await expect(standing(page)).toHaveAttribute('d', (await line.getAttribute('d')) ?? '');

      const ink = await colorNamed(page, 'var(--ink)');

      await expect(standing(page), kind).toHaveCSS('stroke', ink);
      expect(await strengthOf(standing(page)), kind).toBe(1);
      expect(await nearestTo(reader, before, ink), kind).toBeGreaterThan(100);
      expect(
        await nearestTo(reader, await page.screenshot({ clip: around }), ink),
        kind,
      ).toBeLessThan(30);
    }
  });
}

test('what stands out with a line lets a press through, to the line and to its boxes', async ({
  page,
}) => {
  await showBoxes(page);

  const places = await placesOn(page);
  const { x, y } = await middleOfLine(lineToPress(page));

  await page.mouse.move(x, y);
  await expect(page.locator(frameOfLine)).toHaveCount(2);
  expect(await placesOn(page)).toEqual(places);

  const taking = await page
    .locator(`${lineThatStandsOut}, ${lineThatStandsOut} *, ${frameOfLine}`)
    .evaluateAll((all) => all.map((each) => getComputedStyle(each).pointerEvents));

  expect(new Set(taking)).toEqual(new Set(['none']));

  const box = page.locator(`${group}[aria-label^="Group p1, "]`);
  const { x: left, y: top, width, height } = await boxOf(box);
  const takesTheMouse = await page.evaluate(
    ({ at, frame }) => document.elementFromPoint(at.x, at.y)?.matches(frame),
    { at: { x: left + 1, y: top + height / 2 }, frame: frameOfLine },
  );

  expect(takesTheMouse).toBe(false);

  for (const each of await page.locator(frameOfLine).all()) {
    await expect(each).toHaveCSS('border', `2px solid ${await colorNamed(page, 'var(--ink)')}`);
  }

  await page.mouse.down();
  await expect(standing(page)).toHaveCount(1);
  await page.mouse.up();
  await expect(statusOf(page)).toHaveText('b3 and p1, 5 links');

  await page.mouse.move(x, y);
  await expect(standing(page)).toHaveCount(1);
  await page.mouse.click(left + width / 2, top + 14);
  await expect(box).toHaveAttribute('data-is-picked', 'true');
  await expect(standing(page)).toHaveCount(0);
});

test('a pick keeps its frame when the mouse is on a line that ends there', async ({ page }) => {
  await showBoxes(page);

  const [{ press, framed } = {}] = picksOn(page);

  if (press === undefined || framed === undefined) {
    throw new Error('There is nothing to pick.');
  }

  await press.click();
  await expect(framed).toHaveAttribute('data-is-picked', 'true');

  const { x, y } = await middleOfLine(lineToPress(page));

  await page.mouse.move(2, 2);

  const before = await framesOf(framed);

  await page.mouse.move(x, y);
  await expect(page.locator(frameOfLine)).toHaveCount(1);
  expect(await framesOf(framed)).toEqual(before);
});

test('a box with the focus keeps its blue frame when the mouse is on its line', async ({
  page,
  context,
}) => {
  const reader = await context.newPage();

  await showBoxes(page);
  await button(page, /^p1$/).click();
  await page.keyboard.press('Escape');
  await expect(statusOf(page)).toBeEmpty();
  await expect(button(page, /^p1$/)).toBeFocused();

  const box = await boxOf(page.locator(`${group}[aria-label^="Group p1, "]`));
  const edge = { x: box.x, y: box.y + box.height - 20, width: 3, height: 6 };
  const { x, y } = await middleOfLine(lineToPress(page));

  await page.mouse.move(2, 2);

  const before = await page.screenshot({ clip: edge });

  await page.mouse.move(x, y);
  await expect(page.locator(frameOfLine)).toHaveCount(2);

  const after = await page.screenshot({ clip: edge });
  const [ink, path] = [await colorNamed(page, 'var(--ink)'), await colorNamed(page, 'var(--path)')];

  expect(await nearestTo(reader, before, path)).toBeLessThan(30);
  expect(await nearestTo(reader, after, path)).toBeLessThan(30);
  expect(await nearestTo(reader, after, ink)).toBeGreaterThan(60);
});

test('in high contrast colors a line under the mouse and its two frames have the color of a selection', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await showBoxes(page);

  for (const kind of ['[data-old-use="false"]', '[data-old-use="true"]']) {
    const line = lineWith(page, kind);
    const { x, y } = await middleOfLine(line);

    await page.mouse.move(x, y);
    await expect(standing(page)).toHaveAttribute('d', (await line.getAttribute('d')) ?? '');
    await expect(page.locator(frameOfLine)).toHaveCount(2);

    const found = await page.evaluate(
      ([line = '', frame = '']) => {
        const colors = [
          ...Array.from(document.querySelectorAll(line), (path) => {
            const { fill, stroke } = getComputedStyle(path);

            return stroke === 'none' ? fill : stroke;
          }),
          ...Array.from(
            document.querySelectorAll(frame),
            (each) => getComputedStyle(each).borderTopColor,
          ),
        ];

        return [...new Set(colors)];
      },
      [`${lineThatStandsOut} ${lineOfBoxes} > path`, frameOfLine],
    );

    expect({ kind, colors: found }).toEqual({
      kind,
      colors: [await colorNamed(page, 'Highlight')],
    });
  }
});

/** For the keyboard, one for each line of the box with this name. */
const linesOfBox = (page: Page, name: string): Locator =>
  page.getByRole('toolbar', { name: `Lines of ${name}` }).getByRole('button');

test('the keyboard alone goes from a box to its lines, opens one and comes back to it', async ({
  page,
}) => {
  await showBoxes(page);

  const lines = linesOfBox(page, 'p1');
  const last = lines.last();

  await tabTo(page, button(page, /^p1$/));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(button(page, /^src\/p\.ts, /)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(lines.first()).toBeFocused();

  for (let line = 1; line < (await lines.count()); line += 1) {
    await page.keyboard.press('ArrowDown');
    await expect(lines.nth(line)).toBeFocused();
    await expect.poll(() => isFocusInSight(page)).toBe(true);
  }

  await expect(last).toBeFocused();

  const { zoom } = await moveOf(page);

  await page.keyboard.press('Enter');
  await expect(panelOf(page)).toBeVisible();
  await expect(last).not.toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panelOf(page)).toBeHidden();
  await expect(last).toBeFocused();
  await expect.poll(() => isFocusInSight(page)).toBe(true);

  await page.keyboard.press('Enter');
  await tabTo(page, button(page, 'Full screen'), 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(mapOf(page)).toBeHidden();
  await tabTo(page, button(page, 'Close'), 'Tab');
  await page.keyboard.press('Enter');
  await expect(last).toBeFocused();
  await expect.poll(() => isFocusInSight(page)).toBe(true);
  expect((await moveOf(page)).zoom).toBeCloseTo(zoom, 5);
});

test('the map goes to the end of a line with the focus, where that is out of sight', async ({
  page,
}) => {
  await showBoxes(page);

  const lines = linesOfBox(page, 'p1');

  await tabTo(page, lines.first());

  for (let press = 0; press < 6; press += 1) {
    await page.keyboard.press('+');
    await nextFrames(page);
  }

  const places = new Set<string>();

  for (let line = 1; line < (await lines.count()); line += 1) {
    await page.keyboard.press('ArrowDown');
    await expect(lines.nth(line)).toBeFocused();
    await expect.poll(() => isFocusInSight(page)).toBe(true);
    places.add(JSON.stringify(await moveOf(page)));
  }

  expect(places.size, 'the map has moved').toBeGreaterThan(1);
});

test('the way back to a line leaves a small map as small as it is', async ({ page }) => {
  const ways = [() => button(page, 'Close').click(), () => page.keyboard.press('Escape')];

  for (const goBack of ways) {
    await showBoxes(page);

    const line = linesOfBox(page, 'p1').first();

    await tabTo(page, line);
    await page.keyboard.press('Enter');
    await expect(panelOf(page)).toBeVisible();
    await zoomFarOut(page);

    const { zoom } = await moveOf(page);

    await panelOf(page).getByRole('heading', { level: 2 }).click();
    await goBack();
    await expect(line).toBeFocused();
    await nextFrames(page);
    expect((await moveOf(page)).zoom).toBeCloseTo(zoom, 5);
  }
});

test('a line whose focus is not shown after a press of the mouse shows it with the next key', async ({
  page,
}) => {
  await showBoxes(page);

  const line = linesOfBox(page, 't1');

  await tabTo(page, line);
  await page.keyboard.press('Enter');
  await button(page, 'Close').click();
  await expect(line).toBeFocused();
  await expect(page.locator(lineWithFocus)).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await expect(line).toBeFocused();
  await expect(page.locator(lineWithFocus)).toHaveCount(1);
});

test('the focus makes a very faint line the strongest one, with a line along both its sides', async ({
  page,
  context,
}) => {
  const reader = await context.newPage();

  await showBoxes(page);
  await page.setViewportSize(WIDE);
  await button(page, /^src\/n\.ts, /).click();
  await expect(panelOf(page)).toBeVisible();
  await button(page, 'Whole map').click();

  const lines = linesOfBox(page, 'p1');
  const line = page.locator(`${lineWithFocus} > ${lineOfBoxes} > path`).first();

  await page.mouse.move(2, 2);
  await tabTo(page, lines.first(), 'Shift+Tab');

  for (let index = 0; index < (await lines.count()); index += 1) {
    await expect(lines.nth(index)).toBeFocused();
    await nextFrames(page);

    const [ink, path] = [
      await colorNamed(page, 'var(--ink)'),
      await colorNamed(page, 'var(--path)'),
    ];

    await expect(line).toHaveCSS('stroke', ink);
    expect(await strengthOf(line)).toBe(1);

    const { x, y } = await middleOfLine(line);
    const map = await boxOf(mapOf(page));

    expect(x - 12, 'it is in sight').toBeGreaterThan(map.x);
    expect(x + 12, 'it is in sight').toBeLessThan(map.x + map.width);
    expect(y - 12, 'it is in sight').toBeGreaterThan(map.y);
    expect(y + 12, 'it is in sight').toBeLessThan(map.y + map.height);

    const picture = await page.screenshot({
      clip: { x: x - 12, y: y - 12, width: 24, height: 24 },
    });

    expect(await nearestTo(reader, picture, ink), 'small dots are not full ink').toBeLessThan(60);
    expect(await nearestTo(reader, picture, path)).toBeLessThan(30);
    await page.keyboard.press('ArrowDown');
  }
});

test('a press of the mouse on a line leaves no look of the focus behind', async ({ page }) => {
  await showBoxes(page);

  const { x, y } = await middleOfLine(lineToPress(page));

  await page.mouse.click(x, y);
  await expect(panelOf(page)).toBeVisible();
  await expect(page.locator(lineWithFocus)).toHaveCount(0);
  await button(page, 'Close').click();
  await expect(panelOf(page)).toBeHidden();
  await expect(page.locator(lineWithFocus)).toHaveCount(0);
  await expect(button(page, 'Code panel')).toBeFocused();
});

test('a line with the focus has the color of a selection in high contrast colors', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await showBoxes(page);
  await tabTo(page, linesOfBox(page, 'p1').first());

  const selection = await colorNamed(page, 'Highlight');
  const strokes = await page
    .locator(lineThatStandsOut)
    .evaluate((element) =>
      Array.from(
        element.querySelectorAll(':scope > path:first-child, :scope > g > path:first-child'),
        (path) => getComputedStyle(path).stroke,
      ),
    );

  expect(strokes).toEqual([selection, selection]);
});

test('the lines of a box are accessible with the focus on one, and picked', async ({ page }) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await showBoxes(page);
    await tabTo(page, linesOfBox(page, 'p1').first());

    for (const step of ['focus', 'picked'] as const) {
      const { violations } = await new AxeBuilder({ page }).analyze();

      expect({ colorScheme, step, violations: violations.map(({ id }) => id) }).toEqual({
        colorScheme,
        step,
        violations: [],
      });

      await page.keyboard.press('Enter');
      await expect(panelOf(page)).toBeVisible();
    }
  }
});

for (const { links, names } of [
  { links: 'several links', names: ['b3', 'p1'] },
  { links: 'one link', names: ['u1', 'p1'] },
]) {
  test(`of the two boxes of a line with ${links}, the panel does not cover the one further to the right`, async ({
    page,
  }) => {
    await showBoxes(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await nextFrames(page);

    const boxes = names.map((name) => page.locator(`${group}[aria-label^="Group ${name}, "]`));
    const map = await boxOf(mapOf(page));

    const rightOf = async (box: Locator): Promise<number> => {
      const { x, width } = await boxOf(box);

      return x + width;
    };

    const rights = await Promise.all(boxes.map(rightOf));
    const further = boxes[rights.indexOf(Math.max(...rights))] ?? page.locator(group);
    const zoomed = (await boxOf(further)).width;

    await page.mouse.move(map.x + map.width / 2, map.y + map.height - 8);
    await page.mouse.wheel(Math.max(...rights) - (map.x + map.width - 30), 0);
    await expect.poll(async () => map.x + map.width - (await rightOf(further))).toBeCloseTo(30, 0);

    const { x, y } = await middleOfLine(
      page.locator('.pressable-line').nth(names[0] === 'b3' ? 0 : 1),
    );

    await page.mouse.click(x, y);
    await expect(panelOf(page)).toBeVisible();

    const beside = await boxOf(mapOf(page));

    expect(beside.width).toBeLessThan(map.width - 100);
    await expect(async () => {
      expect(await rightOf(further)).toBeLessThanOrEqual(beside.x + beside.width);
    }).toPass();
    expect((await boxOf(further)).x).toBeGreaterThanOrEqual(beside.x);
    expect((await boxOf(further)).width).toBeCloseTo(zoomed, 1);
  });
}

/** One line with 14 links between two files, whose pieces all use each other. */
function manyLinks(): ReviewPackage {
  const [left, right] = ['a', 'b'].map((file) =>
    Array.from({ length: 14 }, (_, index) => `${file}/${file}${String(index + 1)}`),
  );
  const insideOf = (names: string[] = []): string[] =>
    names.flatMap((from) => names.filter((to) => to !== from).map((to) => `${from} > ${to}`));
  const between = (left ?? []).map((from, index) => `${from} > ${String(right?.[index])}`);
  const [first = '', ...others] = [...(left ?? []), ...(right ?? [])];

  return packageOf({
    stories: [
      story(modified(codeAt(first)), ...others.map((name) => fullStep(modified(codeAt(name)), 1))),
    ],
    edgeUses: linked(...insideOf(left), ...insideOf(right), ...between),
  });
}

test('the links of a line and the reading order are each scrolled as they were', async ({
  page,
}) => {
  await page.setViewportSize({ width: HIGH.width, height: 650 });
  await showMapOf(page, served, manyLinks());
  await closeBoxes(page);

  const pressLine = (): Promise<void> =>
    lineToPress(page).evaluate((line) => {
      line.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    });

  const links = page.getByRole('group', { name: 'Links behind the line' });
  const order = page.getByRole('group', { name: 'Pieces in reading order' });
  const scrolled = (list: Locator): Promise<number> => list.evaluate(({ scrollTop }) => scrollTop);

  const scroll = async (list: Locator, distance: number): Promise<void> => {
    await list.evaluate((element, top) => {
      element.scrollTop = top;
    }, distance);
    await nextFrames(page);
    expect(await scrolled(list)).toBe(distance);
  };

  await button(page, 'Code panel').click();
  await scroll(order, 40);

  await pressLine();
  await expect(links).toBeVisible();
  expect(await scrolled(links)).toBe(0);
  await scroll(links, 20);

  await links.getByRole('button', { name: 'a7 references b7' }).click();
  await expect(links).toBeHidden();
  await button(page, 'Back to the links').click();
  await expect.poll(() => scrolled(links)).toBe(20);

  await pressLine();
  await expect(panelOf(page).getByRole('heading', { level: 2 })).toBeFocused();
  await expect.poll(() => scrolled(links)).toBe(20);

  await button(page, 'Reading order').click();
  await expect.poll(() => scrolled(order)).toBe(40);
});

/** Words on a line that are cut off, or that lie on a card, a frame of something else, or other words. */
const wordsInTheWay = (page: Page): Promise<string[]> =>
  page.locator(viewport).evaluate(
    (map: Element, { words, solid, frames }: Record<'words' | 'solid' | 'frames', string>) => {
      const all = Array.from(map.querySelectorAll<HTMLElement>(words));

      const edgesOf = (element: Element): number[] => {
        const { left, top, right, bottom } = element.getBoundingClientRect();

        return [left, top, right, bottom];
      };

      const share = (one: Element, other: Element): boolean => {
        const [a, b] = [edgesOf(one), edgesOf(other)];
        const reach = (start: number): number =>
          Math.min(a[start + 2] ?? 0, b[start + 2] ?? 0) - Math.max(a[start] ?? 0, b[start] ?? 0);

        return reach(0) > 0.5 && reach(1) > 0.5;
      };

      const isInside = (one: Element, frame: Element): boolean => {
        const [a, b] = [edgesOf(one), edgesOf(frame)];

        return [1, 1, -1, -1].every((way, i) => ((a[i] ?? 0) - (b[i] ?? 0)) * way >= 0);
      };

      return all.flatMap((each, index) => {
        const others = all.slice(index + 1);
        const { scrollWidth, clientWidth, scrollHeight, clientHeight, textContent } = each;
        const isCut = scrollWidth > clientWidth + 1 || scrollHeight > clientHeight + 1;
        const hits = [
          ...[...others, ...Array.from(map.querySelectorAll(solid))].filter((other) =>
            share(each, other),
          ),
          ...Array.from(map.querySelectorAll(frames)).filter(
            (frame) => share(each, frame) && !isInside(each, frame),
          ),
        ];

        return [
          ...(isCut ? [`${textContent} is cut off`] : []),
          ...hits.map(
            (hit) => `${textContent} lies on ${hit.getAttribute('aria-label') ?? hit.textContent}`,
          ),
        ];
      });
    },
    {
      words: wordsOnLine,
      solid: `${file}, ${SHARED_PARTS.cardInFile}, ${SHARED_PARTS.roundButton}`,
      frames: `${group}, ${SHARED_PARTS.openedFile}`,
    },
  );

/** The same letters on each system. The font of a system can be wider than the map counts with. */
const AS_WIDE_AS_COUNTED = "Arial, 'Liberation Sans'";

for (const width of [1440, 600]) {
  test(`the words on lit lines are whole and lie on nothing else, in a window ${String(width)} pixels wide`, async ({
    page,
  }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 900 });
    await showMapOf(page, served, mapByFolderReview());
    await page.evaluate((font) => {
      document.documentElement.style.setProperty('--font-words', font);
    }, AS_WIDE_AS_COUNTED);
    await nextFrames(page);

    const titles = page.locator(SHARED_PARTS.boxTitle);
    let count = 0;

    for (const press of ['Compact', 'Detailed', 'Open MapState', 'Compact']) {
      await pressTool(page, press);
      await nextFrames(page);

      for (let index = 0; index < (await titles.count()); index += 1) {
        await titles.nth(index).focus();
        await page.keyboard.press('Enter');
        await expect(titles.nth(index).locator('xpath=ancestor::*[@data-kind][1]')).toHaveAttribute(
          'data-is-picked',
          'true',
        );
        await nextFrames(page);

        const name = (await titles.nth(index).textContent()) ?? '';

        count += await page.locator(wordsOnLine).count();
        expect(await wordsInTheWay(page), `${press}, ${name}`).toEqual([]);
        await page.keyboard.press('Escape');
      }
    }

    expect(count).toBeGreaterThan(50);
  });
}
