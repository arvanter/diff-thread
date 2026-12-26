import { expect, test, type Page } from '@playwright/test';
import { changeInFolders } from '../../../web/test/helpers/change-in-folders.js';
import { everyKind } from '../../../web/test/helpers/every-kind.js';
import { PARTS, TO_BE_SEEN, drawnMap } from './helpers/drawn-as-counted.js';
import {
  HIGH,
  button,
  closeChanges,
  nextFrames,
  openChange,
  showMapOf,
  type OpenChange,
} from './helpers/open-change.js';

/** What the command serves; the tests give the page the data of made-up changes. */
let served: OpenChange;

test.beforeAll(async () => {
  served = await openChange('signature-change');
});

test.afterAll(closeChanges);

const MAPS = [
  {
    change: everyKind,
    presses: [
      'Compact',
      /^settle, /,
      'Mark as reviewed',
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
      'By folder',
      'Detailed',
      /^send, /,
      'Mark as reviewed',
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
];

/** What the presses above lead to, by story and by folder: the looks that have frames of their own. */
const LOOKS = [PARTS.storyBox, PARTS.folderBox].flatMap((box) => {
  const card = `${box} ${PARTS.card}`;

  return [
    ...['true', 'false'].map((isOpen) => `${box}[data-open="${isOpen}"]`),
    ...['true', 'false'].map((isLit) => `${box}[data-is-on-path="${isLit}"]`),
    ...['true', 'false'].map((isLit) => `${box}[data-has-fact="${isLit}"]`),
    `[data-picked="circle"] ${box}[data-is-on-path="true"]`,
    `${card}[aria-current="true"] + ${PARTS.circleButton}`,
    `${card}[data-is-on-path="true"]`,
    `${card}[data-has-fact="true"]`,
    `${card}[data-has-fact="true"][data-is-on-path="false"]`,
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
      await button(page, press).first().press('Enter');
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
