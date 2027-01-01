/// <reference lib="dom" />
import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import type { ReviewPackage } from '@diffthread/core/types';
import { buildFixtureRepo } from '../../../../core/test/helpers/build-fixture-repo.js';
import { findPageMemory } from '../../../../web/test/helpers/find-page-memory.js';
import { SHARED_PARTS } from '../../../../web/test/helpers/parts.js';
import { startView, stopView } from './installed-command.js';

/** Room for the map and the code beside it. */
export const HIGH = { width: 1320, height: 900 };

const FIXTURES = path.resolve(import.meta.dirname, '../../../../../fixtures');

export interface OpenChange {
  address: string;
  repoRoot: string;
}

interface Options {
  /** The folder of the fixture that holds its installed packages. */
  installed?: string;
  /** For the command, on top of the environment of the test. */
  env?: NodeJS.ProcessEnv;
}

const cleanUps: (() => Promise<void>)[] = [];

/** Runs `diffthread view` for the change of a fixture. */
export async function openChange(
  fixture: string,
  { installed, env = {} }: Options = {},
): Promise<OpenChange> {
  const repo = await buildFixtureRepo(
    path.join(FIXTURES, fixture),
    installed === undefined ? {} : { installed },
  );

  cleanUps.push(async () => repo.cleanup());

  const view = startView(repo.repoRoot, { base: repo.baseRef, head: repo.headRef }, env);

  cleanUps.push(async () => stopView(view));

  return { address: await view.printed, repoRoot: repo.repoRoot };
}

/** Stops each command and removes each repository that `openChange` made. */
export async function closeChanges(): Promise<void> {
  for (const cleanUp of cleanUps.splice(0).reverse()) {
    await cleanUp();
  }
}

export async function showMap(page: Page, { address }: OpenChange): Promise<void> {
  await page.goto(`${address}#map`);
  await expect(mapOf(page)).toBeVisible();
}

/** The maps as the page names them, which the presses of a test can name too. */
export const MapName = { files: 'Files', stories: 'Stories', folders: 'Folders' } as const;

export type MapName = (typeof MapName)[keyof typeof MapName];

const KIND_OF_MAP = { Files: 'group', Stories: 'story', Folders: 'folder' } as const;

/** What the page keeps of its map, as far as is needed to go to another one. */
interface FoundMap {
  review: { pieceCount: number; folderLevels: readonly { folders: readonly unknown[] }[] };
  memory: {
    change: (next: (state: { shown?: string; byFolder?: unknown }) => unknown) => void;
  };
}

/** To the map by folder, and to the one by story without a story, no button of the page leads. */
async function goToHiddenMap(page: Page, map: 'Stories' | 'Folders'): Promise<void> {
  const found = await page.evaluateHandle(findPageMemory);

  await found.evaluate((page, map) => {
    const { memory, review } = page as FoundMap;

    memory.change(({ shown: _shown, ...state }) => {
      const [level] = review.folderLevels;

      if (map === 'Stories' || level === undefined) {
        return state;
      }

      const folders =
        review.pieceCount > 20 ? [] : review.folderLevels.flatMap((each) => each.folders);

      return {
        ...state,
        shown: 'folder',
        byFolder: state.byFolder ?? { level, open: new Set(folders) },
      };
    });
  }, map);
}

export async function goToMap(page: Page, map: MapName): Promise<void> {
  const shown = page.locator(`[data-map="${KIND_OF_MAP[map]}"]`);

  await expect(page.locator('[data-map]')).toBeVisible();

  if ((await shown.count()) === 0) {
    await (map === MapName.files
      ? button(page, 'Back to Files').press('Enter')
      : goToHiddenMap(page, map));
  }

  await expect(shown).toBeVisible();
}

export async function showStories(page: Page, change: OpenChange): Promise<void> {
  await showMap(page, change);
  await goToMap(page, MapName.stories);
}

/** Gives the page the data of another change, whose files are not on disk. */
export async function answerWith(page: Page, reviewPackage: ReviewPackage): Promise<void> {
  await page.route('**/review-package.json', async (route) =>
    route.fulfill({ json: reviewPackage }),
  );
  await page.route('**/editor', async (route) => route.fulfill({ json: [] }));
}

/** Shows another change on the map of a page that is open for `change`. */
export async function showMapOf(
  page: Page,
  change: OpenChange,
  reviewPackage: ReviewPackage,
): Promise<void> {
  await answerWith(page, reviewPackage);
  await showMap(page, change);
}

/** The same, with the map by story. */
export async function showStoriesOf(
  page: Page,
  change: OpenChange,
  reviewPackage: ReviewPackage,
): Promise<void> {
  await answerWith(page, reviewPackage);
  await showStories(page, change);
}

export function mapOf(page: Page): Locator {
  return page.getByRole('application', { name: 'Map' });
}

export function panelOf(page: Page): Locator {
  return page.getByRole('region', { name: 'Code panel' });
}

/** What the page says about what is lit on the map. */
export function statusOf(page: Page): Locator {
  return page.getByRole('main').getByRole('status');
}

export function litCards(page: Page): Locator {
  return page.locator(`${SHARED_PARTS.card}[data-is-on-path="true"]`);
}

export function button(page: Page, name: string | RegExp): Locator {
  return page.getByRole('button', { name });
}

/** Goes on from the code panel, and marks what is open when it isn’t yet. */
export function nextInPanel(page: Page): Locator {
  return panelOf(page).getByRole('button', { name: /^Next(, and mark as reviewed)?$/ });
}

export function previousInPanel(page: Page): Locator {
  return panelOf(page).getByRole('button', { name: 'Previous', exact: true });
}

/** What is in “View” on the map with boxes of files, and above the older maps. */
const IN_VIEW: readonly (string | RegExp)[] = ['Compact', 'Detailed', 'System', 'Light', 'Dark'];

const isMap = (name: string | RegExp): name is MapName =>
  Object.values<string | RegExp>(MapName).includes(name);

export function viewButton(page: Page): Locator {
  return page.getByRole('button', { name: 'View', exact: true });
}

/** The panel of “View”, which this opens. */
export async function openView(page: Page): Promise<Locator> {
  if ((await viewButton(page).getAttribute('aria-expanded')) !== 'true') {
    await viewButton(page).press('Enter');
  }

  return page.getByRole('group', { name: 'View of the map' });
}

async function pressInView(page: Page, findIn: (view: Locator) => Locator): Promise<void> {
  const view = await openView(page);

  await findIn(view).press('Enter');

  if (await view.isVisible()) {
    await page.keyboard.press('Escape');
  }
}

/**
 * Presses the first button of that name, and the one of exactly that name when there is one. Above
 * the boxes of files, a choice is in “View”, which this opens and closes. Goes to a map of that name.
 */
export async function pressTool(page: Page, name: string | RegExp): Promise<void> {
  if (isMap(name)) {
    await goToMap(page, name);

    return;
  }

  if (IN_VIEW.includes(name) && (await viewButton(page).count()) > 0) {
    await pressInView(page, (view) => view.getByRole('button', { name, exact: true }));

    return;
  }

  const exact = typeof name === 'string' ? page.getByRole('button', { name, exact: true }) : null;
  const isThere = exact !== null && (await exact.count()) > 0;

  await (isThere ? exact : button(page, name)).first().press('Enter');
}

/** Stops the light on a pick, and starts it again. */
export async function pressShimmer(page: Page): Promise<void> {
  await pressInView(page, (view) => view.getByRole('switch', { name: 'Shimmer' }));
}

export function mapRowOf(page: Page): Locator {
  return page.locator(SHARED_PARTS.mapRow);
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();

  if (box === null) {
    throw new Error('not on the screen');
  }

  return {
    x: Math.round(box.x),
    y: Math.round(box.y),
    width: Math.round(box.width),
    height: Math.round(box.height),
  };
}

/** A map that gets another size begins to slide a few frames after that. */
const STILL_FRAMES = 6;

/** Waits until the page has drawn what was done last, and nothing on its map moves any more. */
export async function nextFrames(page: Page): Promise<void> {
  await page.evaluate(
    async ({ map, moving, frames }) =>
      new Promise<void>((resolve) => {
        const placeNow = (): string | undefined =>
          document.querySelector<HTMLElement>(map)?.style.transform;
        let [place, still] = [placeNow(), 0];

        const look = (): void => {
          const now = placeNow();

          still = now === place && document.querySelector(moving) === null ? still + 1 : 0;
          place = now;

          if (still === frames) {
            resolve();
          } else {
            requestAnimationFrame(look);
          }
        };

        requestAnimationFrame(look);
      }),
    { map: SHARED_PARTS.viewport, moving: SHARED_PARTS.belowMovement, frames: STILL_FRAMES },
  );
}
