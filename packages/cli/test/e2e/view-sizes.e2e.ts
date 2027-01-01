import { FactKind, type Fact, type ReviewPackage } from '@diffthread/core/types';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { aroundAPick } from '../../../web/test/helpers/around-a-pick.js';
import { changeInFolders } from '../../../web/test/helpers/change-in-folders.js';
import { bigChange } from '../../../web/test/helpers/big-change.js';
import { everyKind } from '../../../web/test/helpers/every-kind.js';
import { smallChange } from '../../../web/test/helpers/small-change.js';
import { usedByMany } from '../../../web/test/helpers/used-by-many.js';
import { PRESS, SPACE } from '../../../web/src/ui/values.js';
import { closeBoxes, closeBoxesAfter } from './helpers/close-boxes.js';
import { cutOrCovered } from './helpers/cut-or-covered.js';
import { PARTS, TO_BE_SEEN, drawnMap } from './helpers/drawn-as-counted.js';
import {
  boxOf,
  button,
  closeChanges,
  HIGH,
  mapOf,
  mapRowOf,
  nextFrames,
  openChange,
  panelOf,
  pressShimmer,
  pressTool,
  showMap,
  showMapOf,
  showStoriesOf,
  viewButton,
  type OpenChange,
} from './helpers/open-change.js';
import { openAllIn } from './helpers/open-groups.js';
import { textsTooLarge } from './helpers/texts-too-large.js';

/** Has gaps and files that were set aside. The maps show made-up changes in its place. */
let served: OpenChange;

test.beforeAll(async () => {
  served = await openChange('hostile-text', { installed: 'installed' });
});

test.afterAll(closeChanges);

const LONG_NAME = 'RefundNotificationController.loadEverythingThatStepOneNeeds';

/** The round card that stands for the code of another story is as high as a card can be. */
function longNames(): ReviewPackage {
  const written = JSON.stringify(everyKind());

  return JSON.parse(
    written.replaceAll('OrdersAfterDeliveryPage.refund', LONG_NAME),
  ) as ReviewPackage;
}

/** A warning about code that has no square, so that its file has a ring. */
function warnedUnchanged(): ReviewPackage {
  const { walkthrough, ...change } = smallChange();
  const warnings = walkthrough.context.symbols.map(({ symbol }): Fact => ({
    kind: FactKind.callersNotUpdated,
    symbol,
  }));

  return { ...change, walkthrough: { ...walkthrough, facts: [...walkthrough.facts, ...warnings] } };
}

const MAPS = [
  {
    change: everyKind,
    presses: [
      'Stories',
      'Compact',
      /^settle, /,
      'Reviewed',
      'Detailed',
      /^2 circular dependencies: /,
      'Compact',
      'Close all',
      'Path of story 1',
      /^Callers not updated \(/,
      'Detailed',
      /^2 circular dependencies: /,
      'Path of story 1',
      'Close all',
      'Clear the path',
    ],
  },
  {
    change: changeInFolders,
    presses: [
      'Folders',
      'Detailed',
      /^send, /,
      'Reviewed',
      /^Circular dependency: /,
      'Close all',
      'Level down',
      'Open all',
      'Uses src/lib: 2 links',
      'Close all',
      /^Gap \(/,
      'Close all',
      'Level down',
      'Open all',
      /^Circular dependency: /,
      'Compact',
    ],
  },
  {
    change: changeInFolders,
    presses: [
      'Stories',
      'Open all',
      /^Circular dependency \(/,
      /^send, /,
      'Path of story 2',
      'Folders',
      'Open all',
    ],
  },
  { change: longNames, presses: ['Stories', 'Compact', 'Detailed'] },
  { change: longNames, presses: ['Files', /^src\/settle\.ts, /, 'Detailed', 'Close'] },
  {
    change: () => bigChange(15),
    presses: ['Files', 'Start', 'Next, and mark as reviewed', 'Detailed'],
  },
  { change: warnedUnchanged, presses: ['Files', 'Detailed'] },
  {
    change: aroundAPick,
    presses: ['Files', /^p1$/, 'Detailed', /^src\/p\.ts, /, 'Clear'],
  },
  {
    change: everyKind,
    presses: [
      'Files',
      'Open oldRefund',
      'Open OrdersAfterDeliveryPage.refund',
      'Detailed',
      /^settle, /,
      'Compact',
      'Clear',
    ],
  },
];

/** What the presses above lead to, by story and by folder: the looks that have frames of their own. */
const LOOKS = [PARTS.storyBox, PARTS.folderBox].flatMap((box) => {
  const card = `${box} ${PARTS.card}`;

  return [
    ...['true', 'false'].map((isOpen) => `${box}[data-open="${isOpen}"]`),
    ...['true', 'false'].map((isLit) => `${box}[data-is-on-path="${isLit}"]`),
    ...['true', 'false'].map((isLit) => `${box}[data-has-fact="${isLit}"]`),
    `[data-picked="circle"] ${box}[data-is-on-path="true"]`,
    `[data-picked="circle"] ${card}[data-is-on-path="true"]`,
    `${card}[data-is-on-path="true"][aria-current="true"]`,
    `${card}[aria-current="true"] + ${PARTS.circleButton}`,
    `${card}[data-is-on-path="true"]`,
    `${card}[data-has-fact="true"]`,
    `${card}[data-has-fact="true"][data-is-on-path="false"]`,
    `${card}[data-has-fact="true"][data-is-on-path="false"][aria-current="true"]`,
    `${card}[data-kind="unchanged"]`,
    `${card}[style*="width: 216px"]`,
    `${card}[style*="width: 280px"]`,
    `${box} ${PARTS.wordsAboveName}`,
    `${box} ${PARTS.reviewedCount}:text("reviewed")`,
    `${box} ${PARTS.tick}:text("✓")`,
    `${box} ${PARTS.chip}:text("circular dependenc")`,
  ];
});

async function looksOn(page: Page): Promise<string[]> {
  const amounts = await Promise.all(LOOKS.map((look) => page.locator(look).count()));

  return LOOKS.filter((_, index) => amounts[index] !== 0);
}

async function pressEverything(page: Page): Promise<{ wrong: string[]; neverSeen: string[] }> {
  const allWrong: string[] = [];
  const allSeen = new Set<string>();

  await page.setViewportSize(HIGH);

  for (const { change, presses } of MAPS) {
    await page.goto('about:blank');
    await showMapOf(page, served, change());

    for (const press of presses) {
      await pressTool(page, press);

      await closeBoxesAfter(page, press);

      await nextFrames(page);

      const { seen, wrong } = await drawnMap(page);

      allWrong.push(...wrong.map((what) => `after “${String(press)}”, ${what}`));
      [...seen, ...(await looksOn(page))].forEach((what) => allSeen.add(what));
    }
  }

  return {
    wrong: allWrong,
    neverSeen: [...TO_BE_SEEN, ...LOOKS].filter((what) => !allSeen.has(what)),
  };
}

test('the map is drawn with the sizes that it was counted with', async ({ page }) => {
  expect(await pressEverything(page)).toEqual({ wrong: [], neverSeen: [] });
});

test('the map is drawn with the sizes that it was counted with in high contrast too', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });

  expect(await pressEverything(page)).toEqual({ wrong: [], neverSeen: [] });
});

const ROW_OF_TOOLS = PRESS.press + SPACE.near;

/** How much higher than the edge of the window the map may end, where the panel is beside it. */
const WINDOWS = [
  { width: 1440, height: 900, spare: [0] },
  { width: 1280, height: 900, spare: [0] },
  { width: 1280, height: 700, spare: [0] },
  { width: 1210, height: 900, spare: [0] },
  { width: 1060, height: 900, spare: [0, ROW_OF_TOOLS] },
  { width: 1000, height: 900, spare: [0, ROW_OF_TOOLS] },
  { width: 480, height: 900, spare: undefined },
];

async function outOfPlace(page: Page, where: string): Promise<string[]> {
  const wrong: string[] = [];

  for (const { spare, ...size } of WINDOWS) {
    await page.setViewportSize(size);
    await nextFrames(page);

    const tops = await page
      .getByRole('navigation')
      .getByRole('link')
      .evaluateAll((tabs) => tabs.map((tab) => tab.getBoundingClientRect().top));
    const bottoms = await mapOf(page).evaluateAll((maps) =>
      maps.map((map) => map.getBoundingClientRect().bottom + scrollY),
    );
    const found = [
      ...(await cutOrCovered(page)),
      ...(await textsTooLarge(page)).map((words) => `“${words ?? ''}” is larger than its place`),
      ...(new Set(tops).size === 1 ? [] : ['the tabs take more than one row']),
      ...bottoms
        .map((bottom) => size.height - SPACE.near - bottom)
        .filter((rest) => spare?.every((one) => Math.abs(rest - one) > 1))
        .map((rest) => `the map ends ${String(rest)} above the edge of the window`),
    ];

    wrong.push(
      ...found.map((what) => `${where}, ${String(size.width)} × ${String(size.height)}: ${what}`),
    );
  }

  return wrong;
}

const MAPS_AND_CODE = [
  {
    change: everyKind,
    presses: [
      'Stories',
      'Compact',
      'Detailed',
      /^settle, /,
      'Reviewed',
      'Side by side',
      /^2 circular dependencies: /,
      'Reading order',
    ],
  },
  { change: changeInFolders, presses: ['Folders', 'Open all', 'Detailed', /^send, /] },
  { change: everyKind, presses: ['Files', 'Detailed', /^src\/settle\.ts, /] },
  { change: aroundAPick, presses: ['Files', /^p1$/, /^src\/p\.ts, /, 'Clear'] },
  { change: usedByMany, presses: ['Files', 'Detailed', /lines behind boxes$/] },
];

test('no words are cut off and nothing is covered, in a wide, a normal and a narrow window', async ({
  page,
}) => {
  const wrong: string[] = [];

  await showMap(page, served);

  for (const section of [/^Overview/, /^Gaps/, /^Set aside/]) {
    await openAllIn(page, section);
    wrong.push(...(await outOfPlace(page, String(section))));
  }

  for (const { change, presses } of MAPS_AND_CODE) {
    await page.goto('about:blank');
    await showMapOf(page, served, change());

    for (const press of presses) {
      await pressTool(page, press);

      await closeBoxesAfter(page, press);

      await expect(mapOf(page)).toBeVisible();
      wrong.push(...(await outOfPlace(page, `after “${String(press)}”`)));
    }
  }

  expect(wrong).toEqual([]);
});

test('the map ends at the edge of the window with a wider font too', async ({ page }) => {
  const wrong: string[] = [];

  for (const { change, presses } of [
    { change: everyKind, presses: ['Files', 'Stories'] },
    { change: changeInFolders, presses: ['Folders'] },
  ]) {
    await page.goto('about:blank');
    await showMapOf(page, served, change());
    await page.evaluate(() => {
      document.documentElement.style.setProperty('--font-words', "Verdana, 'DejaVu Sans'");
    });

    for (const press of presses) {
      await pressTool(page, press);

      await closeBoxesAfter(page, press);

      wrong.push(...(await outOfPlace(page, `after “${press}”`)));
    }
  }

  expect(wrong).toEqual([]);
});

test('the map ends at the edge of the window with the button for lines behind boxes', async ({
  page,
}) => {
  await showMapOf(page, served, usedByMany());
  await closeBoxes(page);
  await button(page, /lines behind boxes$/).click();

  const bottoms: number[] = [];

  for (const font of ['system-ui', "Verdana, 'DejaVu Sans'"]) {
    await page.evaluate((words) => {
      document.documentElement.style.setProperty('--font-words', words);
    }, font);

    for (const width of [880, 1000, 1060, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await nextFrames(page);

      const { y, height } = await boxOf(mapOf(page));

      bottoms.push(y + height);
    }
  }

  expect(new Set(bottoms)).toEqual(new Set([900 - SPACE.near]));
});

/** Where the map ends, and what of it and of its zoom buttons is out of the window. */
async function outOfWindow(page: Page): Promise<string[]> {
  await nextFrames(page);

  const { height } = await boxOf(mapOf(page));
  const parts = [mapOf(page), ...(await page.getByRole('group', { name: 'Zoom' }).all())];

  const outside = await Promise.all(
    parts.map(async (part) =>
      part.evaluate((element) => {
        const { top, bottom, left, right } = element.getBoundingClientRect();

        return scrollY === 0 &&
          top >= 0 &&
          left >= 0 &&
          bottom <= innerHeight &&
          right <= innerWidth
          ? []
          : [`${element.ariaLabel ?? ''} from ${String(top)} to ${String(bottom)}`];
      }),
    ),
  );

  return [...outside.flat(), ...(height < 300 ? [`only ${String(height)} high`] : [])];
}

for (const { width, height, lowest } of [
  { width: 759, height: 900, lowest: 620 },
  { width: 600, height: 900, lowest: 620 },
  { width: 480, height: 1000, lowest: 740 },
  { width: 375, height: 1120, lowest: 800 },
]) {
  test(`all of the map is in a window ${String(width)} pixels wide, however many rows are above it`, async ({
    page,
  }) => {
    const wrong: string[] = [];

    await page.setViewportSize({ width, height: lowest });
    await showMapOf(page, served, changeInFolders());
    expect(await outOfWindow(page)).toEqual([]);

    await page.setViewportSize({ width, height });

    const maps = [
      { change: everyKind, presses: ['Files'] },
      { change: everyKind, presses: ['Stories', 'Path of story 1'] },
      { change: changeInFolders, presses: ['Folders'] },
      { change: usedByMany, presses: ['Files'] },
    ];
    const fonts = ['system-ui', "Verdana, 'DejaVu Sans'"];

    for (const { change, presses, font } of maps.flatMap((map) =>
      fonts.map((each) => ({ ...map, font: each })),
    )) {
      await page.goto('about:blank');
      await showMapOf(page, served, change());
      await page.evaluate((words) => {
        document.documentElement.style.setProperty('--font-words', words);
      }, font);

      for (const press of presses) {
        await pressTool(page, press);
        await closeBoxesAfter(page, press);

        for (const rows of [0, 1, 2]) {
          await button(page, 'Back to Files')
            .locator('xpath=../..')
            .or(mapRowOf(page))
            .evaluate((tools, more) => {
              tools.style.paddingBottom = `${String(more)}px`;
            }, rows * ROW_OF_TOOLS);

          const found = await outOfWindow(page);

          wrong.push(...found.map((what) => [font, press, `${String(rows)} rows`, what].join()));
        }
      }
    }

    expect(wrong).toEqual([]);
  });
}

test('in a narrow window a pick changes neither the place nor the height of the map, but for once', async ({
  page,
}) => {
  await page.setViewportSize({ width: 759, height: 900 });
  await showMapOf(page, served, longNames());
  await closeBoxes(page);

  for (const width of [759, 480, 375]) {
    await page.setViewportSize({ width, height: 900 });

    const title = page.locator(PARTS.group).first().getByRole('button').first();

    await title.press('Enter');
    await nextFrames(page);

    const picked = await boxOf(mapOf(page));

    for (const press of [
      () => button(page, 'Clear').click(),
      () => title.press('Enter'),
      () => page.keyboard.press('Escape'),
    ]) {
      await press();
      await nextFrames(page);
      expect(await boxOf(mapOf(page)), String(width)).toEqual(picked);
    }
  }
});

test('the code in full screen fills a narrow window, and leaves nothing to scroll', async ({
  page,
}) => {
  await showStoriesOf(page, served, everyKind());
  await button(page, /^settle, /)
    .first()
    .press('Enter');

  for (const width of [759, 480, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await button(page, 'Full screen').click();
    await nextFrames(page);

    const { y, height } = await boxOf(panelOf(page));
    const rest = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);

    expect(rest, String(width)).toBe(0);
    expect(800 - y - height, String(width)).toBe(2 * SPACE.near);
    await button(page, 'Back to the map').click();
  }
});

const lineOf = (page: Page): Locator => page.locator('.pressable-line').first();

function pressLine(line: Element): void {
  line.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
}

async function showBoxesInWideFont(page: Page, change: ReviewPackage): Promise<void> {
  await page.goto('about:blank');
  await page.unrouteAll();
  await showMapOf(page, served, change);
  await closeBoxes(page);
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--font-words', "Verdana, 'DejaVu Sans'");
  });
}

/** All of the row above the map, without what is picked and the button for lines behind boxes. */
function placesInRow(page: Page, compared = 'button, [role="progressbar"]'): Promise<string[]> {
  return page.locator('.map-and-panel').evaluate(
    (map, { mapRow, compared, notCompared }) => {
      const row = map.parentElement?.querySelector(mapRow);
      const parts = Array.from(row?.querySelectorAll(compared) ?? []).filter(
        (part) => part.closest(notCompared) === null && !part.textContent.includes('lines behind'),
      );

      return [map, ...(row ? [row] : []), ...parts].map((each) => {
        const { x, y, width, height } = each.getBoundingClientRect();

        return [x, y + scrollY, width, height].join(' ');
      });
    },
    {
      mapRow: PARTS.mapRow,
      compared,
      notCompared: '[data-has-pick], [role="group"] [role="group"]',
    },
  );
}

const WIDTHS_OF_ROW = [1440, 1040, 1000, 880, 800, 600, 375];

test('nothing in the row above the map moves, whatever is picked, marked or open', async ({
  page,
}) => {
  const inPanel = (name: string | RegExp): Locator => panelOf(page).getByRole('button', { name });

  for (const width of WIDTHS_OF_ROW) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('about:blank');
    await page.unrouteAll();
    await showMapOf(page, served, aroundAPick());
    await closeBoxes(page);
    await nextFrames(page);

    const before = await placesInRow(page);

    expect(before, String(width)).toHaveLength(8);

    const steps: [step: string, act: () => Promise<unknown>][] = [
      ['a box', () => button(page, /^p1$/).press('Enter')],
      ['the code of a file', () => button(page, /^src\/p\.ts, /).press('Enter')],
      [
        'a link',
        () =>
          inPanel(/^line \d+: .* references /)
            .first()
            .press('Enter'),
      ],
      ['another file', () => button(page, /^src\/u\.ts, /).press('Enter')],
      [
        'going on',
        () =>
          mapRowOf(page)
            .getByRole('button', { name: /^Next, and/ })
            .press('Enter'),
      ],
      ['a mark', () => inPanel(/^Reviewed$/).press('Enter')],
      ['a line', () => lineOf(page).evaluate(pressLine)],
      ['the light off', () => pressShimmer(page)],
      ['the light on', () => pressShimmer(page)],
      ['less motion', () => page.emulateMedia({ reducedMotion: 'reduce' })],
      ['high contrast', () => page.emulateMedia({ forcedColors: 'active' })],
      [
        'as before',
        () => page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'none' }),
      ],
      [
        'all reviewed',
        async () => {
          const next = mapRowOf(page)
            .getByRole('button', { name: /^(Start|Next)/ })
            .first();

          while (
            (await mapRowOf(page).getByRole('button', { name: 'All reviewed' }).count()) === 0
          ) {
            await next.press('Enter');
          }
        },
      ],
      ['letting go', () => button(page, 'Clear').press('Enter')],
      [
        'another map and back',
        async () => {
          await pressTool(page, 'Folders');
          await pressTool(page, 'Files');
          await closeBoxes(page);
        },
      ],
    ];

    for (const [step, act] of steps) {
      await act();
      await nextFrames(page);

      const [map = '', ...row] = await placesInRow(page);
      const [mapBefore = '', ...rowBefore] = before;

      expect(row, `${String(width)}, ${step}`).toEqual(rowBefore);
      expect(map.split(' ')[1], `${String(width)}, ${step}`).toBe(mapBefore.split(' ')[1]);
    }
  }
});

test('the map begins and ends where the styles count it to, at each width', async ({ page }) => {
  await showMapOf(page, served, aroundAPick());

  for (const [width, above] of [
    [1440, 125],
    [880, 125],
    [879, 169],
    [760, 169],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await nextFrames(page);

    const { y, height } = await boxOf(mapOf(page));

    expect([width, height]).toEqual([width, 900 - above]);
    expect(y + height, String(width)).toBeLessThanOrEqual(900);
  }
});

test('the row above the map cuts neither the two numbers nor a button, and shortens only the name', async ({
  page,
}) => {
  for (const font of ['system-ui', "Verdana, 'DejaVu Sans'"]) {
    await page.goto('about:blank');
    await page.unrouteAll();
    await showMapOf(page, served, longNames());
    await closeBoxes(page);
    await page.evaluate((words) => {
      document.documentElement.style.setProperty('--font-words', words);
    }, font);
    await page.locator(PARTS.group).first().getByRole('button').first().press('Enter');

    for (const width of [...WIDTHS_OF_ROW, 480]) {
      await page.setViewportSize({ width, height: 900 });
      await nextFrames(page);

      const wrong = await mapRowOf(page).evaluate((row, pickCount) => {
        const around = row.getBoundingClientRect();
        const parts = Array.from(
          row.querySelectorAll(`button, ${pickCount}, [role="progressbar"]`),
        );
        const places = parts.map((part) => part.getBoundingClientRect());

        return parts.flatMap((part, index) => {
          const place = places[index] ?? new DOMRect();
          const isOut = place.left < around.left - 0.5 || place.right > around.right + 0.5;
          const isCovered = places.some(
            (other, at) =>
              at !== index &&
              Math.min(place.right, other.right) - Math.max(place.left, other.left) > 0.5 &&
              Math.min(place.bottom, other.bottom) - Math.max(place.top, other.top) > 0.5,
          );

          return isOut || isCovered ? [part.ariaLabel ?? part.textContent] : [];
        });
      }, PARTS.pickCount);

      expect(wrong, `${font}, ${String(width)}`).toEqual([]);
    }
  }
});

test('the row above the map is one row down to a window 880 pixels wide, with a wide font too', async ({
  page,
}) => {
  for (const change of [aroundAPick, usedByMany]) {
    await showBoxesInWideFont(page, change());

    const rows: number[][] = [];

    for (const width of [1440, 1121, 1040, 1039, 1000, 880, 879]) {
      await page.setViewportSize({ width, height: 900 });
      await nextFrames(page);

      const { height } = await boxOf(mapRowOf(page));

      rows.push([width, height]);
    }

    expect(rows).toEqual([
      [1440, PRESS.press],
      [1121, PRESS.press],
      [1040, PRESS.press],
      [1039, PRESS.press],
      [1000, PRESS.press],
      [880, PRESS.press],
      [879, PRESS.press + ROW_OF_TOOLS],
    ]);
  }
});

const BEHIND = /lines behind boxes$/;

test('the button for lines behind boxes stands on the map, and lies on nothing else there', async ({
  page,
}) => {
  await showMapOf(page, served, usedByMany());
  await closeBoxes(page);

  const others = [
    page.getByRole('group', { name: 'Zoom' }),
    page.locator('.react-flow__attribution'),
  ];

  const expectInCorner = async (where: string): Promise<void> => {
    const [frame, corner] = [await boxOf(mapOf(page)), await boxOf(button(page, BEHIND))];
    const [right, bottom] = [corner.x + corner.width, corner.y + corner.height];

    expect([corner.x - frame.x, frame.y + frame.height - bottom], where).toEqual([
      SPACE.inside,
      PRESS.press + SPACE.inside + SPACE.near,
    ]);

    expect(right - frame.x, where).toBeLessThanOrEqual(204);

    for (const other of others) {
      const { x, y } = await boxOf(other);

      expect(right <= x || bottom <= y, where).toBe(true);
    }
  };

  for (const font of ['system-ui', "Verdana, 'DejaVu Sans'"]) {
    await page.evaluate((words) => {
      document.documentElement.style.setProperty('--font-words', words);
    }, font);

    for (const width of [1440, 1000, 880]) {
      await page.setViewportSize({ width, height: 900 });
      await nextFrames(page);
      await expectInCorner(`${font}, ${String(width)}, the panel closed`);
      await button(page, BEHIND).click();
      await expect(panelOf(page)).toBeVisible();
      await expectInCorner(`${font}, ${String(width)}, the panel open`);
      await button(page, BEHIND).click();
      await expect(panelOf(page)).toBeHidden();
    }
  }
});

test('the button for lines behind boxes stays under the pointer when it is pressed, at any width', async ({
  page,
}) => {
  await showMapOf(page, served, usedByMany());
  await closeBoxes(page);

  const places = async (): Promise<unknown[]> => [
    await boxOf(button(page, BEHIND)),
    await boxOf(viewButton(page)),
    (await boxOf(mapOf(page))).y,
    await page.evaluate(() => scrollY),
  ];

  for (const font of ['system-ui', "Verdana, 'DejaVu Sans'"]) {
    await page.evaluate((words) => {
      document.documentElement.style.setProperty('--font-words', words);
    }, font);

    for (const { width, height } of [
      ...[1440, 880, 879, 875, 860, 800, 480, 375].map((width) => ({ width, height: 900 })),
      { width: 860, height: 700 },
    ]) {
      await page.setViewportSize({ width, height });
      await nextFrames(page);

      const where = `${font}, ${String(width)} × ${String(height)}`;
      const before = await places();
      const [behind, map] = [await boxOf(button(page, BEHIND)), await boxOf(mapOf(page))];

      expect(behind.y > map.y, where).toBe(width >= 880);

      await button(page, BEHIND).click();
      await expect(panelOf(page)).toBeVisible();
      await nextFrames(page);
      expect(await places(), `${where}, the panel open`).toEqual(before);

      await button(page, BEHIND).click();
      await expect(panelOf(page)).toBeHidden();
      await nextFrames(page);
      expect(await places(), `${where}, the panel closed`).toEqual(before);
    }
  }
});

test('the button for lines behind boxes moves no tool and no map in a narrow window when it comes', async ({
  page,
}) => {
  const placesWith = async (change: ReviewPackage): Promise<unknown[]> => {
    await showBoxesInWideFont(page, change);

    const places: unknown[] = [];

    for (const width of [879, 800, 720, 540]) {
      await page.setViewportSize({ width, height: 900 });
      await nextFrames(page);

      places.push([width, ...(await placesInRow(page, 'button')), await boxOf(mapOf(page))]);
    }

    return places;
  };

  const without = await placesWith(aroundAPick());

  await expect(button(page, BEHIND)).toHaveCount(0);
  expect(await placesWith(usedByMany())).toEqual(without);
  await expect(button(page, BEHIND)).toHaveCount(1);
});

test('the button for lines behind boxes stays under the pointer on a page that is scrolled', async ({
  page,
}) => {
  await showMapOf(page, served, usedByMany());
  await closeBoxes(page);

  for (const width of [1440, 880, 860]) {
    await page.setViewportSize({ width, height: 700 });
    await nextFrames(page);

    const { y } = await boxOf(button(page, BEHIND));

    await page.evaluate((to) => {
      scrollTo(0, to);
    }, y - 20);
    await nextFrames(page);

    const before = await boxOf(button(page, BEHIND));

    expect(before.y, String(width)).toBeLessThan(y);

    await button(page, BEHIND).click();
    await expect(panelOf(page)).toBeVisible();
    await nextFrames(page);
    expect(await boxOf(button(page, BEHIND)), String(width)).toEqual(before);
    await expect(button(page, BEHIND)).not.toBeFocused();
    await expect(page.locator(':focus')).toBeInViewport();

    await button(page, BEHIND).click();
    await expect(panelOf(page)).toBeHidden();
    await page.evaluate(() => {
      scrollTo(0, 0);
    });
  }
});

test('the list of lines behind boxes comes into sight in a window too low for it', async ({
  page,
}) => {
  await showMapOf(page, served, usedByMany());
  await closeBoxes(page);

  for (const { width, height } of [
    { width: 640, height: 400 },
    { width: 800, height: 400 },
  ]) {
    await page.setViewportSize({ width, height });
    await nextFrames(page);
    await button(page, BEHIND).click();

    const title = panelOf(page).getByRole('heading', { level: 2 });

    await expect(title).toBeFocused();
    await expect(title).toBeInViewport({ ratio: 1 });

    const { y, height: high } = await boxOf(title);

    expect(Math.round(y + high), `${String(width)}, no further than that`).toBe(height);

    await button(page, BEHIND).click();
    await expect(panelOf(page)).toBeHidden();
    await page.evaluate(() => {
      scrollTo(0, 0);
    });
  }
});

test('the button for lines behind boxes moves neither the row nor the map when it comes', async ({
  page,
}) => {
  const placesWith = async (change: ReviewPackage): Promise<unknown[]> => {
    await showBoxesInWideFont(page, change);

    const places: unknown[] = [];

    for (const width of [1440, 1121, 1120, 1040, 1039, 880]) {
      await page.setViewportSize({ width, height: 900 });
      await nextFrames(page);

      places.push([width, ...(await placesInRow(page, 'button'))]);
    }

    return places;
  };

  const without = await placesWith(aroundAPick());

  await expect(button(page, /lines behind boxes$/)).toHaveCount(0);

  const withButton = await placesWith(usedByMany());

  await expect(button(page, /lines behind boxes$/)).toHaveCount(1);
  expect(withButton).toEqual(without);
});

test('a thin grip and a link on a line of its own are large enough to press', async ({ page }) => {
  await page.setViewportSize(HIGH);
  await showMap(page, served);
  await button(page, 'Code panel').click();

  const { x, y, width, height } = await boxOf(page.getByRole('separator'));
  const before = await boxOf(panelOf(page));

  await page.mouse.move(x + width / 2 - 10, y + height / 4);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 - 60, y + height / 4);
  await page.mouse.up();
  await nextFrames(page);

  expect((await boxOf(panelOf(page))).width).toBe(before.width + 50);

  await openAllIn(page, /^Overview/);

  const link = page.getByRole('link', { name: 'Show only these on the map' }).first();

  expect((await boxOf(link)).height).toBe(24);
});
