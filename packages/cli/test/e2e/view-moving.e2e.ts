/// <reference lib="dom" />
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { ReviewPackage } from '@diffthread/core/types';
import { found } from '../../../web/test/helpers/found.js';
import { mapByFolderReview } from '../../../web/test/helpers/map-by-folder-change.js';
import { SHARED_PARTS } from '../../../web/test/helpers/parts.js';
import { smallChange } from '../../../web/test/helpers/small-change.js';
import { moveOf } from './helpers/move-of.js';
import {
  boxOf,
  button,
  closeChanges,
  mapOf,
  mapRowOf,
  nextFrames,
  nextInPanel,
  openChange,
  panelOf,
  pressTool,
  showMapOf,
  statusOf,
  type Box,
  type OpenChange,
} from './helpers/open-change.js';
import { pixelsOf } from './helpers/picture.js';

/** Some systems draw letters with colored edges, but only where nothing moves. */
test.use({ launchOptions: { args: ['--disable-lcd-text'] } });

let served: OpenChange;

test.beforeAll(async () => {
  served = await openChange('file-lifecycle');
});

test.afterAll(closeChanges);

const { belowMovement, boxTitle, file, group, light, movement, roundButton } = SHARED_PARTS;

/** The map itself, and not what is seen moving above it. */
const ON_MAP = `${SHARED_PARTS.viewport} .stories`;

const WIDE = { width: 1440, height: 900 };
/** In milliseconds. */
const PICTURE = 16;
const OPENING = 300;
/** Between two pictures nothing goes further than this part of its way. The curve is steepest in its middle. */
const LARGEST_STEP = 0.25;

/** On the map with boxes of files, with motion, and with a clock that only goes on when it is told to. */
async function showHeld(
  page: Page,
  reviewPackage: ReviewPackage = mapByFolderReview(),
): Promise<void> {
  await page.setViewportSize(WIDE);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await showMapOf(page, served, reviewPackage);
  await expect(page.locator(group).first()).toBeVisible();
  await nextFrames(page);
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 10_000));
}

const goOn = async (page: Page, time: number): Promise<void> => page.clock.runFor(time);

/** For what waits for a moment that has no time. */
async function goOnSlowly(page: Page, time: number): Promise<void> {
  for (let gone = 0; gone < time; gone += 1) {
    await goOn(page, 1);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

const titleOf = (page: Page, name: string): Locator =>
  page.locator(`${ON_MAP} > ${group}[aria-label^="Group ${name}, "] ${boxTitle}`);

const nextIn = (page: Page): Locator => nextInPanel(page);

const isMoving = async (page: Page): Promise<boolean> =>
  (await page.locator(belowMovement).count()) > 0;

const namesOfOpen = async (page: Page): Promise<(string | null)[]> =>
  page
    .locator(`${ON_MAP} ${roundButton}[aria-label^="Close "]`)
    .evaluateAll((all) => all.map((each) => each.getAttribute('aria-label')));

/** Without the pointer, which would lie on something. */
async function middleOf(locator: Locator): Promise<[number, number]> {
  const { x, y, width, height } = await boxOf(locator);

  return [x + width / 2, y + height / 2];
}

async function pressAt(page: Page, [x, y]: readonly [number, number]): Promise<void> {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
}

interface SeenBox {
  name: string;
  title: Box;
  box: Box;
  button: Box;
}

/** What is seen of each box: on the map, or while that is moving, above it. */
async function seenBoxes(page: Page): Promise<SeenBox[]> {
  const ofMap = `${(await isMoving(page)) ? movement : ON_MAP} ${group}`;

  return page.locator(ofMap).evaluateAll(
    (all, { title: titles, round: rounds }) => {
      const byName = new Map<string, { title?: Element; round?: Element }>();

      const placeOf = (element: Element): Box => {
        const { x, y, width, height } = element.getBoundingClientRect();

        return { x, y, width, height };
      };

      for (const box of all) {
        const [title, round] = [titles, rounds].map((part) => box.querySelector(part));
        const name = box.getAttribute('aria-label') ?? '';

        byName.set(name, {
          ...byName.get(name),
          ...(title && { title }),
          ...(round && { round }),
        });
      }

      return [...byName].flatMap(([name, { title, round }]) => {
        const box = title?.closest('[data-kind="group"]');

        return title && box && round
          ? [{ name, title: placeOf(title), box: placeOf(box), button: placeOf(round) }]
          : [];
      });
    },
    { title: boxTitle, round: roundButton },
  );
}

const rightOf = ({ x, width }: Box): number => x + width;

/** Each picture, from the last one before the movement to the first one after it. */
async function picturesOf(page: Page, begin: () => Promise<void>): Promise<SeenBox[][]> {
  const pictures = [await seenBoxes(page)];

  await begin();
  pictures.push(await seenBoxes(page));

  while (await isMoving(page)) {
    await goOn(page, PICTURE);
    pictures.push(await seenBoxes(page));
  }

  return pictures;
}

const placesOf = (pictures: readonly SeenBox[][], name: string): SeenBox[] =>
  pictures.flatMap((boxes) => boxes.filter((each) => each.name === name));

const numbersOf = ({ title, box, button: round }: SeenBox): number[] => [
  title.x,
  title.y,
  box.x,
  box.y,
  rightOf(box),
  box.y + box.height,
  round.x,
  round.y,
];

/** Each number goes one way, from the start to the end, and never leaps. */
function expectSmooth(places: readonly SeenBox[], name: string): void {
  const rows = places.map(numbersOf);
  const [first = [], last = []] = [rows[0], rows.at(-1)];

  first.forEach((start, i) => {
    const way = (last[i] ?? NaN) - start;

    rows.slice(1).forEach((row, picture) => {
      const step = (row[i] ?? NaN) - (rows[picture]?.[i] ?? NaN);
      const what = `${name}, number ${String(i)}, picture ${String(picture + 1)}`;

      expect(step * Math.sign(way), what).toBeGreaterThan(-0.05);
      expect(Math.abs(step), what).toBeLessThan(Math.abs(way) * LARGEST_STEP + 0.05);
    });
  });
}

for (const { cards, name } of [
  { cards: 'Compact', name: 'Folder' },
  { cards: 'Compact', name: 'AnyLayout' },
  { cards: 'Detailed', name: 'Folder' },
]) {
  test(`${name} is seen opening and closing from its title, with ${cards} cards, and all boxes go along evenly`, async ({
    page,
  }) => {
    await showHeld(page);

    if (cards === 'Detailed') {
      await pressTool(page, cards);
      await goOn(page, 2 * OPENING);
    }

    for (const act of ['Open', 'Close']) {
      const pictures = await picturesOf(page, async () => {
        await button(page, `${act} ${name}`).press('Enter');
        expect(await isMoving(page)).toBe(true);
      });
      const label =
        (await titleOf(page, name)
          .locator('xpath=ancestor::*[@data-kind]')
          .getAttribute('aria-label')) ?? '';
      const own = placesOf(pictures, label);
      const before = found(own[0]);

      expect(pictures.length, act).toBeGreaterThan(OPENING / PICTURE);
      expect(pictures.length, act).toBeLessThan(OPENING / PICTURE + 5);
      expect(own.length, act).toBe(pictures.length);

      own.forEach(({ title, box, button: round }, picture) => {
        const what = `${act}, picture ${String(picture)}`;

        expect(title.x, what).toBeCloseTo(before.title.x, 1);
        expect(title.y, what).toBeCloseTo(before.title.y, 1);
        expect(rightOf(box) - rightOf(round), what).toBeCloseTo(
          rightOf(before.box) - rightOf(before.button),
          1,
        );
        expect(round.y - box.y, what).toBeCloseTo(before.button.y - before.box.y, 1);
      });

      for (const other of new Set(pictures.flat().map((each) => each.name))) {
        expectSmooth(placesOf(pictures, other), `${act}, ${other}`);
      }
    }
  });
}

/**
 * How many of 10,000 pixels have a color that was nowhere within `around` pixels before, by more
 * than anyone sees.
 */
async function changedPixels(
  reader: Page,
  [before, after]: readonly [Buffer, Buffer],
  around: number,
): Promise<number> {
  const pictures = [await pixelsOf(reader, before), await pixelsOf(reader, after)] as const;

  return reader.evaluate(
    ({ pictures: [{ data: old, width, height }, { data: now }], reach }) => {
      const isLike = (one: number, other: number): boolean =>
        [0, 1, 2].every(
          (color) => Math.abs((now[one + color] ?? 0) - (old[other + color] ?? 0)) <= 24,
        );
      const steps = Array.from({ length: 2 * reach + 1 }, (_, step) => step - reach);
      let count = 0;

      for (let i = 0; i < now.length; i += 4) {
        const isThere =
          isLike(i, i) ||
          steps.some((down) => steps.some((across) => isLike(i, i + 4 * (down * width + across))));

        count += isThere ? 0 : 1;
      }

      return (count * 10_000) / (width * height);
    },
    { pictures, reach: around },
  );
}

const pictureOf = async (page: Page): Promise<Buffer> =>
  page.screenshot({ clip: await boxOf(mapOf(page)), animations: 'allow' });

for (const { look, prepare } of [
  { look: 'nothing picked', prepare: () => Promise.resolve() },
  { look: 'a box picked', prepare: (page: Page) => titleOf(page, 'MapState').press('Enter') },
  { look: 'detailed cards', prepare: (page: Page) => pressTool(page, 'Detailed') },
]) {
  test(`the map looks as before when a movement begins, and as after it when it ends, with ${look}`, async ({
    page,
    context,
  }) => {
    const reader = await context.newPage();

    await page.bringToFront();
    await showHeld(page);
    await prepare(page);
    await goOn(page, 2 * OPENING);

    for (const act of ['Open', 'Close']) {
      const round = button(page, `${act} AnyLayout`);

      await round.focus();

      const before = await pictureOf(page);

      await page.keyboard.press('Enter');
      expect(await isMoving(page), act).toBe(true);

      const first = await pictureOf(page);

      await goOn(page, OPENING - PICTURE);
      expect(await isMoving(page), act).toBe(true);

      const last = await pictureOf(page);

      await goOn(page, 3 * PICTURE);
      expect(await isMoving(page), act).toBe(false);

      const after = await pictureOf(page);

      expect(await changedPixels(reader, [before, first], 1), `${act}, first`).toBeLessThan(50);
      expect(await changedPixels(reader, [last, after], 3), `${act}, last`).toBeLessThan(250);
      expect(await changedPixels(reader, [before, after], 3), act).toBeGreaterThan(400);
    }
  });
}

test('a second press on the spot of the first turns a movement around, and the map is as before', async ({
  page,
}) => {
  await showHeld(page);

  const all = page.locator(`${ON_MAP} > ${group}`);
  const placesNow = async (): Promise<unknown> =>
    all.evaluateAll((boxes) =>
      boxes.map((box) => {
        const { x, y, width, height } = box.getBoundingClientRect();

        return [box.getAttribute('aria-label'), x, y, width, height].map((value) =>
          typeof value === 'number' ? Math.round(value * 100) : value,
        );
      }),
    );

  for (const name of ['Folder', 'AnyLayout', 'MapState']) {
    const at = await middleOf(button(page, `Open ${name}`));
    const before = [await placesNow(), await moveOf(page), await namesOfOpen(page)];

    await pressAt(page, at);
    await goOn(page, 100);

    const onTheWay = await seenBoxes(page);

    await pressAt(page, at);
    expect(await isMoving(page), name).toBe(true);

    const turned = await seenBoxes(page);

    for (const { name: label, box } of onTheWay) {
      const now = turned.find((each) => each.name === label);

      if (now !== undefined) {
        expect(now.box.x, `${name}, ${label}`).toBeCloseTo(box.x, 0);
        expect(now.box.width, `${name}, ${label}`).toBeCloseTo(box.width, 0);
      }
    }

    await goOn(page, 2 * OPENING);
    expect(await isMoving(page), name).toBe(false);
    expect([await placesNow(), await moveOf(page), await namesOfOpen(page)], name).toEqual(before);
  }
});

test('a press on what is seen moving counts, and a press beside all lets go', async ({ page }) => {
  await showHeld(page);

  const seenFile = async (name: string): Promise<[number, number]> =>
    middleOf(page.locator(`${movement} ${group} button[aria-label*="/${name}, "]`).last());
  const seenRound = async (name: string): Promise<[number, number]> =>
    middleOf(page.locator(`${movement} ${group} button[aria-label="Open ${name}"]`).last());

  await button(page, 'Open AnyLayout').press('Enter');
  await goOn(page, 100);
  await pressAt(page, await seenRound('MapState'));
  expect(await namesOfOpen(page)).toEqual(['Close AnyLayout', 'Close MapState']);
  await goOn(page, 2 * OPENING);

  await button(page, 'Close AnyLayout').press('Enter');
  await goOn(page, 100);
  await pressAt(page, await seenFile('page-memory.ts'));
  await expect(statusOf(page)).toContainText('page-memory.ts');
  await expect(panelOf(page)).toBeVisible();
  await goOn(page, 2 * OPENING);

  await button(page, 'Open AnyLayout').press('Enter');
  await goOn(page, 100);
  await expect(statusOf(page)).toContainText('page-memory.ts');

  const map = await boxOf(mapOf(page));

  await pressAt(page, [map.x + 6, map.y + 6]);
  await expect(statusOf(page)).not.toContainText('page-memory.ts');
});

test('a file that the code would cover is pressed on the way, and all goes to its new place evenly', async ({
  page,
}) => {
  await showHeld(page);
  await pressAt(page, await middleOf(button(page, 'Open AnyLayout')));
  await goOn(page, 100);

  const files = page.locator(`${movement} ${group} button[aria-label*=".ts, "]`);
  const places = await files.evaluateAll((all) =>
    all.map((each) => {
      const { x, y, width, height } = each.getBoundingClientRect();

      return [x + width / 2, y + height / 2] as [number, number];
    }),
  );
  const map = await boxOf(mapOf(page));
  const [last] = places
    .filter(([x]) => x < map.x + map.width - 40)
    .sort(([one], [other]) => other - one);

  await page.locator(movement).evaluate((layer) => {
    let count = 0;

    new MutationObserver((changes) => {
      count += changes.filter(({ addedNodes }) => addedNodes.length > 0).length;
      layer.setAttribute('data-times-filled', String(count));
    }).observe(layer, { childList: true });
  });

  const [, ...pictures] = await picturesOf(page, async () => {
    await pressAt(page, found(last));
    await expect(panelOf(page)).toBeVisible();
    await expect.poll(async () => (await boxOf(mapOf(page))).width).toBeLessThan(map.width);
  });
  const names = new Set(pictures.flat().map(({ name }) => name));

  expect(names.size).toBeGreaterThan(3);

  for (const name of names) {
    expectSmooth(placesOf(pictures, name), name);
  }

  const [, , roomAtPanel = NaN] = await roomAround(
    page,
    page.locator(`${ON_MAP} ${file}[aria-current="true"]`),
  );

  expect(roomAtPanel).toBeGreaterThanOrEqual(24);
  expect(roomAtPanel).toBeLessThan(28);
  expect(Number(await page.locator(movement).getAttribute('data-times-filled'))).toBeLessThan(5);
});

test('a scroll that goes on already ends a movement too', async ({ page }) => {
  await showHeld(page);

  const map = await boxOf(mapOf(page));

  const scrollOn = async (): Promise<void> => {
    const { y } = await moveOf(page);

    await page.mouse.wheel(0, 10);
    await expect.poll(async () => (await moveOf(page)).y).not.toBe(y);
  };

  await page.mouse.move(map.x + 8, map.y + 8);
  await scrollOn();
  await button(page, 'Open AnyLayout').press('Enter');
  await goOn(page, PICTURE);
  expect(await isMoving(page)).toBe(true);

  await scrollOn();
  expect(await isMoving(page)).toBe(false);
});

test('a double click on a file that is cut off lets the map slide until all of it is in sight', async ({
  page,
}) => {
  await showHeld(page);

  const map = await boxOf(mapOf(page));
  const pressed = page.locator(`${ON_MAP} ${file}`).first();
  const [x, y] = await middleOf(pressed);

  await page.mouse.move(map.x + 8, map.y + 8);
  await page.mouse.wheel(x - map.x, 0);
  await expect.poll(async () => (await middleOf(pressed))[0]).toBeLessThan(map.x + 1);
  await pressAt(page, [map.x + 20, y]);
  await expect.poll(async () => (await boxOf(mapOf(page))).width).toBeLessThan(map.width);
  await goOn(page, 80);

  const onTheWay = await moveOf(page);

  await page.mouse.down({ clickCount: 2 });
  await goOn(page, 2 * PICTURE);
  await page.mouse.up({ clickCount: 2 });
  await goOn(page, OPENING);
  expect((await moveOf(page)).x).toBeGreaterThan(onTheWay.x);

  const [left] = await roomAround(page, pressed);

  expect(left).toBeGreaterThanOrEqual(24);
  expect(left).toBeLessThan(28);
});

test('a press with the mouse on what is moving never makes the map larger, also after the keyboard', async ({
  page,
}) => {
  await showHeld(page);
  await page.setViewportSize({ width: 760, height: 700 });
  await expect.poll(async () => (await boxOf(mapOf(page))).width).toBeLessThan(760);
  await button(page, 'Whole map').click();

  const { zoom } = await moveOf(page);

  expect(zoom).toBeLessThan(0.6);
  await button(page, 'Open Folder').press('Enter');
  await goOn(page, 100);

  const open = await moveOf(page);

  await pressAt(
    page,
    await middleOf(
      page.locator(`${movement} ${group} button[aria-label*="/fit-text.ts, "]`).last(),
    ),
  );
  await expect(statusOf(page)).toContainText('fit-text.ts');
  expect((await moveOf(page)).zoom).toBe(open.zoom);
});

test('boxes, files and cards are seen going to their new places when the cards become detailed or compact', async ({
  page,
}) => {
  await showHeld(page);
  await button(page, 'Open MapState').press('Enter');
  await goOn(page, 2 * OPENING);

  /** What a label begins with is the same with both kinds of cards. */
  const beginOf = async (part: string): Promise<string> => {
    const label = await page.locator(`${ON_MAP} ${part}`).first().getAttribute('aria-label');

    return `[aria-label^="${(label ?? '').split(', ')[0] ?? ''}"]`;
  };

  const inFile = `${SHARED_PARTS.openedFile}${await beginOf(SHARED_PARTS.openedFile)}`;
  const parts = {
    file: `${inFile}:not([data-gives-look])`,
    card: `${inFile} > button${await beginOf(SHARED_PARTS.cardInFile)}`,
  };
  const placeNowOf = async (part: string): Promise<Box> =>
    boxOf(page.locator(`${(await isMoving(page)) ? movement : ON_MAP} ${part}`).last());

  for (const cards of ['Detailed', 'Compact']) {
    const before = { file: await placeNowOf(parts.file), card: await placeNowOf(parts.card) };
    const pictures = await picturesOf(page, async () => {
      await pressTool(page, cards);
      expect(await isMoving(page), cards).toBe(true);

      for (const part of ['file', 'card'] as const) {
        const { x, y, width } = await placeNowOf(parts[part]);

        expect(x, `${cards}, ${part}`).toBeCloseTo(before[part].x, 0);
        expect(y, `${cards}, ${part}`).toBeCloseTo(before[part].y, 0);
        expect(width, `${cards}, ${part}`).toBeCloseTo(before[part].width, 0);
      }
    });

    expect(pictures.length, cards).toBeGreaterThan(OPENING / PICTURE);

    /** A box that is outside of the window at both ends isn't in the pictures between them. */
    const seen = [...new Set(pictures.flat().map(({ name }) => name))].filter(
      (name) => placesOf(pictures, name).length === pictures.length,
    );

    expect(seen.length, cards).toBeGreaterThan(3);
    seen.forEach((name) => {
      expectSmooth(placesOf(pictures, name), `${cards}, ${name}`);
    });

    for (const part of ['file', 'card'] as const) {
      expect(await placeNowOf(parts[part]), `${cards}, ${part}`).not.toEqual(before[part]);
    }
  }
});

for (const { how, act } of [
  {
    how: 'a drag',
    act: async (page: Page, [x, y]: [number, number]) => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 30, y + 20);
      await page.mouse.move(x + 60, y + 40);
      await page.mouse.up();
    },
  },
  {
    how: 'a scroll',
    act: async (page: Page, [x, y]: [number, number]) => {
      await page.mouse.move(x, y);
      await page.mouse.wheel(0, 40);
    },
  },
  {
    how: 'a pinch',
    act: async (page: Page, [x, y]: [number, number]) => {
      await page.mouse.move(x, y);
      await page.keyboard.down('Control');
      await page.mouse.wheel(0, 40);
      await page.keyboard.up('Control');
    },
  },
  {
    how: 'a zoom button',
    act: async (page: Page) => button(page, 'Zoom in').click(),
  },
]) {
  test(`${how} ends a movement at once, and moves the map as it does without one`, async ({
    page,
  }) => {
    await showHeld(page);

    const map = await boxOf(mapOf(page));
    const ground: [number, number] = [map.x + 8, map.y + 8];
    const round = button(page, 'Open AnyLayout');

    const movedBy = async (): Promise<number[]> => {
      const before = await moveOf(page);

      await act(page, ground);
      await goOn(page, PICTURE);
      await expect
        .poll(async () => JSON.stringify(await moveOf(page)))
        .not.toBe(JSON.stringify(before));
      expect(await isMoving(page), how).toBe(false);
      await goOn(page, 2 * OPENING);

      const { x, y, zoom } = await moveOf(page);

      return [x - before.x, y - before.y, zoom / before.zoom].map((value) =>
        Math.round(value * 100),
      );
    };

    await round.press('Enter');
    await goOn(page, 2 * OPENING);

    const still = await movedBy();

    await button(page, 'Whole map').click();
    await goOn(page, 2 * OPENING);
    await button(page, 'Close AnyLayout').press('Enter');
    await goOn(page, 2 * OPENING);
    await button(page, 'Whole map').click();
    await goOn(page, 2 * OPENING);
    await round.press('Enter');
    await goOn(page, 100);
    expect(await isMoving(page)).toBe(true);

    const onTheWay = await movedBy();

    expect(onTheWay).toEqual(still);
  });
}

test('a second click on a file turns nothing around, and Enter on the way keeps the pick', async ({
  page,
}) => {
  await showHeld(page);
  await button(page, 'Open AnyLayout').press('Enter');
  await goOn(page, 100);

  const at = await middleOf(
    page.locator(`${movement} ${group} button[aria-label*="/fit-text.ts, "]`).last(),
  );

  await page.mouse.dblclick(...at);
  await expect(statusOf(page)).toContainText('fit-text.ts');
  expect(await namesOfOpen(page)).toEqual(['Close AnyLayout']);
  await goOn(page, 2 * OPENING);

  await button(page, 'Close AnyLayout').press('Enter');
  await goOn(page, 100);
  await page.keyboard.press('Enter');
  expect(await isMoving(page)).toBe(true);
  await goOn(page, 2 * OPENING);
  expect(await namesOfOpen(page)).toEqual(['Close AnyLayout']);
  await expect(statusOf(page)).toContainText('fit-text.ts');
});

test('with less motion everything is at its new place at once', async ({ page }) => {
  await showHeld(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const cornerOfTitle = async (): Promise<number[]> => {
    const { x, y } = await boxOf(titleOf(page, 'AnyLayout'));

    return [x, y];
  };

  const before = await cornerOfTitle();

  for (const act of ['Open', 'Close']) {
    await pressAt(page, await middleOf(button(page, `${act} AnyLayout`)));
    expect(await isMoving(page), act).toBe(false);

    const [places, place] = [await seenBoxes(page), await moveOf(page)];

    expect(await cornerOfTitle(), act).toEqual(before);
    await goOn(page, 2 * OPENING);
    expect(await seenBoxes(page), act).toEqual(places);
    expect(await moveOf(page), act).toEqual(place);
  }

  await pressTool(page, 'Detailed');
  expect(await isMoving(page)).toBe(false);
});

test('on the way the focus is on what was pressed, and each box is there once', async ({
  page,
}) => {
  await showHeld(page);
  await titleOf(page, 'MapState').press('Enter');
  await goOn(page, 2 * OPENING);
  await expect(page.locator(`${ON_MAP} ${light}`).first()).toBeVisible();

  const boxes = await page.getByRole('group', { name: /^Group / }).count();

  await button(page, 'Open AnyLayout').press('Enter');

  for (const time of [0, 100, 100]) {
    await goOn(page, time);
    expect(await isMoving(page)).toBe(true);
    await expect(button(page, 'Close AnyLayout')).toBeFocused();
    await expect(page.getByRole('group', { name: /^Group / })).toHaveCount(boxes);
    await expect(page.locator(light)).toHaveCount(0);

    const ids = await page
      .locator('[id]')
      .evaluateAll((elements) => elements.map((element) => element.id));

    expect(new Set(ids).size).toBe(ids.length);
  }

  const [{ violations }] = await Promise.all([
    new AxeBuilder({ page }).analyze(),
    goOnSlowly(page, OPENING / 6),
  ]);

  expect(await isMoving(page)).toBe(true);
  expect(violations).toEqual([]);

  await goOn(page, OPENING);
  expect(await isMoving(page)).toBe(false);
  await expect(page.locator(`${movement} > *`)).toHaveCount(0);
  await expect(page.locator(`${ON_MAP} ${light}`).first()).toBeVisible();
});

/** How far a part ends from each side of the map: left, top, right, bottom. */
async function roomAround(page: Page, part: Locator): Promise<number[]> {
  const [map, { x, y, width, height }] = [await boxOf(mapOf(page)), await boxOf(part)];

  return [x - map.x, y - map.y, map.x + map.width - x - width, map.y + map.height - y - height];
}

/** Each place that the map has, up to where it stands still. */
async function slideOf(page: Page): Promise<{ x: number; y: number }[]> {
  const places = [await moveOf(page)];

  for (let time = 0; time < 2 * OPENING; time += PICTURE) {
    await goOn(page, PICTURE);
    places.push(await moveOf(page));
  }

  return places;
}

test('the map slides for a file that the code would cover, and stays for all others', async ({
  page,
}) => {
  await showHeld(page);

  const files = page.locator(`${ON_MAP} ${file}`);
  const count = await files.count();
  let [slid, stayed] = [0, 0];

  for (let index = 0; index < count; index += 1) {
    const pressed = files.nth(index);

    await button(page, 'Whole map').click();
    await goOn(page, 2 * OPENING);

    const [before, [left = 0, top = 0, right = 0]] = [
      await moveOf(page),
      await roomAround(page, pressed),
    ];
    const map = await boxOf(mapOf(page));

    await pressed.press('Enter');
    await expect(panelOf(page)).toBeVisible();
    await expect.poll(async () => (await boxOf(mapOf(page))).width).toBeLessThan(map.width);

    const panelWidth = map.width - (await boxOf(mapOf(page))).width;
    const places = await slideOf(page);
    const after = places.at(-1);
    const what = (await pressed.getAttribute('aria-label')) ?? '';

    if (right >= panelWidth) {
      stayed += 1;
      expect(after, what).toEqual(before);
    } else {
      const [, , rightNow = NaN] = await roomAround(page, pressed);

      slid += 1;
      expect(rightNow, what).toBeGreaterThanOrEqual(24);
      expect(rightNow, what).toBeLessThan(28);
      expect(after?.y, what).toBeCloseTo(before.y, 2);
      expect(new Set(places.map(({ x }) => x)).size, what).toBeGreaterThan(8);
    }

    await panelOf(page).getByRole('button', { name: 'Close', exact: true }).click();
    await expect(panelOf(page)).toHaveCount(0);
    expect(
      (await slideOf(page)).every(({ x, y }) => x === after?.x && y === after.y),
      what,
    ).toBe(true);
    await page.keyboard.press('Escape');
    expect(
      [left, top].every((room) => room > 0),
      what,
    ).toBe(true);
  }

  expect(slid).toBeGreaterThan(2);
  expect(stayed).toBeGreaterThan(2);
});

test('closing the code moves neither the map nor the page for a file that is cut off by the window', async ({
  page,
}) => {
  const height = 480;

  await showHeld(page);
  await page.setViewportSize({ width: 1320, height });
  await button(page, 'Whole map').click();

  const pressed = page.locator(`${ON_MAP} ${file}`).first();

  await pressed.press('Enter');
  await expect(panelOf(page)).toBeVisible();
  await goOn(page, 2 * OPENING);

  const [map, [, y]] = [await boxOf(mapOf(page)), await middleOf(pressed)];

  await page.mouse.move(map.x + 8, map.y + 8);
  await page.mouse.wheel(0, y - height);
  await expect.poll(async () => (await middleOf(pressed))[1]).toBeLessThan(height + 1);

  const placesNow = async (): Promise<unknown> => [
    await moveOf(page),
    await page.evaluate(() => window.scrollY),
  ];
  const before = await placesNow();

  await panelOf(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(panelOf(page)).toHaveCount(0);
  await expect(pressed).toBeFocused();
  await goOn(page, 2 * OPENING);
  expect(await placesNow()).toEqual(before);
});

test('“Next” brings a card into the middle area of the map, seen sliding, and leaves the focus in the panel', async ({
  page,
}) => {
  await showHeld(page, smallChange());
  await page.locator(`${ON_MAP} ${SHARED_PARTS.cardInFile}`).first().press('Enter');
  await expect(panelOf(page)).toBeVisible();
  await button(page, 'Zoom in').click();
  await button(page, 'Zoom in').click();
  await button(page, 'Zoom in').click();
  await goOn(page, 2 * OPENING);

  const next = nextIn(page);
  let slides = 0;

  while ((await next.count()) > 0) {
    await next.press('Enter');

    const places = await slideOf(page);
    const map = await boxOf(mapOf(page));
    const [x, y] = await middleOf(page.locator(`${ON_MAP} [aria-current="true"]`));

    slides += places.some((place) => place.x !== places[0]?.x || place.y !== places[0].y) ? 1 : 0;

    for (const part of [(x - map.x) / map.width, (y - map.y) / map.height]) {
      expect(part).toBeGreaterThan(0.23);
      expect(part).toBeLessThan(0.76);
    }

    await expect(panelOf(page).locator(':focus')).toHaveCount(1);
  }

  expect(slides).toBeGreaterThan(0);
});

test('going on above the map brings the file of the next card into the middle area, and opens no box', async ({
  page,
}) => {
  await showHeld(page);
  await button(page, 'Zoom in').click();
  await button(page, 'Zoom in').click();
  await button(page, 'Zoom in').click();
  await goOn(page, 2 * OPENING);

  const next = mapRowOf(page).getByRole('button', { name: 'Next, and mark as reviewed' });
  const pickedFile = page.locator(`${ON_MAP} ${file}`, {
    has: page.locator(SHARED_PARTS.pickedSquare),
  });
  const openBoxes = page.getByRole('button', { name: /^Close / });
  const isInMiddle = (part: number, edge: number): boolean => part > edge && part < 1 - edge;
  const before = await openBoxes.count();
  let [slides, stays] = [0, 0];

  await mapRowOf(page).getByRole('button', { name: 'Start' }).press('Enter');
  await slideOf(page);

  const besidePanel = await boxOf(mapOf(page));
  const [startX, startY] = await middleOf(pickedFile);

  expect(isInMiddle((startX - besidePanel.x) / besidePanel.width, 0.23), 'Start').toBe(true);
  expect(isInMiddle((startY - besidePanel.y) / besidePanel.height, 0.23), 'Start').toBe(true);

  await panelOf(page).getByRole('button', { name: 'Close', exact: true }).press('Enter');
  await goOn(page, 2 * OPENING);

  for (let press = 1; press <= 8; press += 1) {
    await next.press('Enter');

    const places = await slideOf(page);
    const [first = { x: 0, y: 0 }, last = first] = [places[0], places.at(-1)];
    const map = await boxOf(mapOf(page));
    const [x, y] = await middleOf(pickedFile);
    const sides = [
      { at: x - map.x, moved: last.x - first.x, length: map.width },
      { at: y - map.y, moved: last.y - first.y, length: map.height },
    ];
    const hasSlid = sides.some(({ moved }) => moved !== 0);
    const wasInMiddle = sides.every(({ at, moved, length }) =>
      isInMiddle((at - moved) / length, 0.27),
    );

    slides += hasSlid ? 1 : 0;
    stays +=
      wasInMiddle && sides.some(({ at, length }) => Math.abs(at / length - 0.5) > 0.02) ? 1 : 0;
    expect(hasSlid && wasInMiddle, String(press)).toBe(false);
    expect(
      sides.every(({ at, length }) => isInMiddle(at / length, 0.23)),
      String(press),
    ).toBe(true);
  }

  expect(slides).toBeGreaterThan(0);
  expect(stays).toBeGreaterThan(0);
  expect(await openBoxes.count()).toBe(before);
});

test('nothing is seen moving after a pick, and also with high contrast something is when a box opens', async ({
  page,
}) => {
  await showHeld(page);
  await titleOf(page, 'MapState').press('Enter');
  expect(await isMoving(page)).toBe(false);

  await page.emulateMedia({ forcedColors: 'active' });
  await button(page, 'Open AnyLayout').press('Enter');
  expect(await isMoving(page)).toBe(true);
});

test('squares and check boxes are seen on the way when a box opens and closes', async ({
  page,
}) => {
  await showHeld(page);

  const seen = (part: string): Locator => page.locator(`${movement} ${group} ${part}`);

  await button(page, 'Open AnyLayout').press('Enter');
  await goOn(page, 50);
  expect(await isMoving(page)).toBe(true);
  expect(await seen(SHARED_PARTS.square).count()).toBeGreaterThan(5);
  await goOn(page, OPENING / 2);
  expect(await isMoving(page)).toBe(true);
  expect(await seen(SHARED_PARTS.checkBox).count()).toBeGreaterThan(5);
  await goOn(page, 2 * OPENING);

  await button(page, 'Close AnyLayout').press('Enter');
  await goOn(page, 50);
  expect(await seen(SHARED_PARTS.checkBox).count()).toBeGreaterThan(5);
  await goOn(page, OPENING / 2);
  expect(await isMoving(page)).toBe(true);
  expect(await seen(SHARED_PARTS.square).count()).toBeGreaterThan(5);
});

test('leaving the map on the way ends all, and shows the end afterwards', async ({ page }) => {
  await showHeld(page);

  const overview = page.getByRole('link', { name: /^Overview/ });
  const back = page.getByRole('link', { name: 'Map', exact: true });

  await button(page, 'Open AnyLayout').press('Enter');

  const opened = await moveOf(page);

  await goOn(page, 100);
  await overview.click();
  await expect(mapOf(page)).toHaveCount(0);
  await back.click();
  await expect(titleOf(page, 'AnyLayout')).toBeVisible();
  expect(await isMoving(page)).toBe(false);
  expect(await namesOfOpen(page)).toEqual(['Close AnyLayout']);
  expect(await moveOf(page)).toEqual(opened);

  await button(page, 'Whole map').click();
  await goOn(page, PICTURE);
  await page.locator(`${ON_MAP} ${file}`).last().press('Enter');
  await expect(panelOf(page)).toBeVisible();
  await goOn(page, 2 * OPENING);

  const next = nextIn(page);

  await button(page, 'Zoom in').click();
  await goOn(page, 2 * OPENING);
  await next.press('Enter');
  await goOn(page, 80);

  const onTheWay = await moveOf(page);

  await overview.click();
  await expect(mapOf(page)).toHaveCount(0);
  await back.click();
  await expect(titleOf(page, 'AnyLayout')).toBeVisible();

  const place = await moveOf(page);

  expect(place).not.toEqual(onTheWay);
  await goOn(page, 2 * OPENING);
  expect(await moveOf(page)).toEqual(place);
});

test('two steps in a row end where they end one by one, and a press on the map stops a slide', async ({
  browser,
}) => {
  /** With this much time after each step, on a map that is so large that it slides. */
  const afterSteps = async (...times: readonly number[]): Promise<[Page, unknown[]]> => {
    const page = await browser.newPage();

    await showHeld(page);
    await button(page, /^Zoom to 100%/).click();
    await page.locator(`${ON_MAP} ${file}`).first().press('Enter');
    await expect(panelOf(page)).toBeVisible();
    await goOn(page, 2 * OPENING);

    const places = [await moveOf(page)];

    for (const time of times) {
      await nextIn(page).press('Enter');
      await goOn(page, time);
      places.push(await moveOf(page));
    }

    return [page, places];
  };

  const steps = Array.from({ length: 8 }, () => 2 * OPENING);
  const [first, oneByOne] = await afterSteps(...steps);
  const [page, inARow] = await afterSteps(...steps.slice(1).map(() => 64), 2 * OPENING);

  expect(new Set(oneByOne.map((place) => JSON.stringify(place))).size).toBeGreaterThan(2);
  expect(inARow.at(-1)).toEqual(oneByOne.at(-1));

  await first.close();

  const { x, y } = await boxOf(mapOf(page));

  while ((await nextIn(page).count()) > 0) {
    const before = await moveOf(page);

    await nextIn(page).press('Enter');
    await goOn(page, 80);

    const onTheWay = await moveOf(page);

    await page.mouse.move(x + 5, y + 5);
    await page.mouse.down();
    await goOn(page, 2 * OPENING);
    expect(await moveOf(page)).toEqual(onTheWay);
    await page.mouse.up();

    if (onTheWay.x !== before.x || onTheWay.y !== before.y) {
      await page.close();

      return;
    }
  }

  throw new Error('No step slides.');
});
