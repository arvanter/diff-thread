import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import type { ReviewPackage } from '@diffthread/core/types';
import { buildFixtureRepo } from '../../../../core/test/helpers/build-fixture-repo.js';
import { startView, stopView } from './installed-command.js';

const FIXTURES = path.resolve(import.meta.dirname, '../../../../../fixtures');

export interface OpenChange {
  address: string;
}

const cleanUps: (() => Promise<void>)[] = [];

/** Runs `diffthread view` for the change of a fixture. */
export async function openChange(fixture: string, installed?: string): Promise<OpenChange> {
  const repo = await buildFixtureRepo(
    path.join(FIXTURES, fixture),
    installed === undefined ? {} : { installed },
  );

  cleanUps.push(async () => repo.cleanup());

  const view = startView(repo.repoRoot, { base: repo.baseRef, head: repo.headRef });

  cleanUps.push(async () => stopView(view));

  return { address: await view.printed };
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

/** Gives the page the data of another change. */
export async function answerWith(page: Page, reviewPackage: ReviewPackage): Promise<void> {
  await page.route('**/review-package.json', async (route) =>
    route.fulfill({ json: reviewPackage }),
  );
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

/** Waits until the page has drawn what was done last. */
export async function nextFrames(page: Page): Promise<void> {
  await page.evaluate(
    async () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );
}
