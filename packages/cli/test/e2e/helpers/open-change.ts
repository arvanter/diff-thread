/// <reference lib="dom" />
import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import type { ReviewPackage } from '@diffthread/core/types';
import { buildFixtureRepo } from '../../../../core/test/helpers/build-fixture-repo.js';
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
