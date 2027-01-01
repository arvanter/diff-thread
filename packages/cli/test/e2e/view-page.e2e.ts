import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  buildFixtureRepo,
  type FixtureRepo,
} from '../../../core/test/helpers/build-fixture-repo.js';
import {
  installedFolder,
  startView,
  stopView,
  type RunningView,
} from './helpers/installed-command.js';
import { SHARED_PARTS } from '../../../web/test/helpers/parts.js';
import { openGroups } from './helpers/open-groups.js';
import { logOf, refuseOthers } from './helpers/page-log.js';

const execFileAsync = promisify(execFile);
const PACKAGES = path.resolve(import.meta.dirname, '../../..');
const FIXTURE = path.resolve(PACKAGES, '../fixtures/hostile-text');

const BASE_BRANCH = '<b>base</b>';
const HEAD_BRANCH = '<img/src=x/onerror=hacked=8>';

const SECTIONS = [
  { hash: '#overview', link: 'Overview', heading: HEAD_BRANCH, groups: 5 },
  { hash: '#map', link: 'Map', heading: 'Map of the change', groups: 0 },
  { hash: '#gaps', link: 'Gaps (2)', heading: 'What DiffThread couldn’t work out', groups: 0 },
  { hash: '#set-aside', link: 'Set aside (5)', heading: 'Set aside from the stories', groups: 5 },
];

const GIT_STATE = [
  ['status', '--porcelain', '--untracked-files=all'],
  ['for-each-ref'],
  ['worktree', 'list', '--porcelain'],
  ['config', '--local', '--list'],
  ['cat-file', '--batch-all-objects', '--batch-check'],
];

let installed = '';
let repo: FixtureRepo | undefined;
let stateBefore: string[] = [];
let view: RunningView | undefined;
let address = '';

async function gitIn(repoRoot: string, args: string[]): Promise<string> {
  return (await execFileAsync('git', args, { cwd: repoRoot })).stdout;
}

async function repoState({ repoRoot }: FixtureRepo): Promise<string[]> {
  const state: string[] = [];

  for (const args of GIT_STATE) {
    state.push(`${args.join(' ')}\n${await gitIn(repoRoot, args)}`);
  }

  return state;
}

function packageFiles(): string[] {
  return readdirSync(installed, { recursive: true, encoding: 'utf8' })
    .map((name) => name.split(path.sep).join('/'))
    .filter((name) => !name.startsWith('node_modules/'));
}

function hackedIn(page: Page): Promise<unknown> {
  return page.evaluate(() => (globalThis as { hacked?: unknown }).hacked);
}

const { boxTitle, fileTitle } = SHARED_PARTS;

/** Of what has the focus. The title of a box or of an opened file has its frame around all of that. */
function framesOfFocus(page: Page): Promise<string[]> {
  return page.locator(':focus').evaluateAll(
    (all, titles) =>
      all.map((each) => {
        const framed = each.matches(titles) ? each.closest('[data-shows-links]') : each;
        const { outlineStyle, outlineWidth } = getComputedStyle(framed ?? each);

        return `${outlineStyle} ${outlineWidth}`;
      }),
    `${boxTitle}, ${fileTitle}`,
  );
}

test.beforeAll(async () => {
  installed = installedFolder();
  repo = await buildFixtureRepo(FIXTURE, { installed: 'installed' });

  await gitIn(repo.repoRoot, ['branch', BASE_BRANCH, repo.baseRef]);
  await gitIn(repo.repoRoot, ['branch', HEAD_BRANCH, repo.headRef]);
  stateBefore = await repoState(repo);

  view = startView(repo.repoRoot, { base: BASE_BRANCH, head: HEAD_BRANCH });
  address = await view.printed;
});

test.afterAll(async () => {
  if (view !== undefined) {
    await stopView(view);
  }

  await repo?.cleanup();
});

test('the command says what it is doing, and prints nothing but the address', async () => {
  expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/[A-Za-z0-9_-]{43}\/$/);
  await expect
    .poll(() => view?.output.stderr.split('\n'))
    .toEqual([
      'diffthread: getting the code before and after the change',
      'diffthread: using the project tsconfig.json',
      'diffthread: reading the code',
      'diffthread: following what references what',
      'diffthread: collecting the code to show',
      'diffthread: serving the review page; press Ctrl-C to stop',
      '',
    ]);
  expect(view?.output.stdout).toBe(`${address}\n`);
});

test('every section shows hostile text as text, offline, accessible in light and dark', async ({
  page,
}) => {
  const { messages, requests } = logOf(page);

  await refuseOthers(page, address);

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto(address);

    for (const { link, heading, groups } of SECTIONS) {
      await page.getByRole('link', { name: link, exact: true }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
      expect(await openGroups(page)).toBe(groups);

      const results = await new AxeBuilder({ page }).analyze();

      expect({
        colorScheme,
        link,
        violations: results.violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)]),
      }).toEqual({ colorScheme, link, violations: [] });
      await expect(
        page.locator('body :is(img, script, iframe, u, marquee, svg:not([aria-hidden="true"]))'),
      ).toHaveCount(0);
      expect(await hackedIn(page)).toBeUndefined();
    }

    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      SECTIONS.at(-1)?.heading ?? '',
    );
  }

  expect(await hackedIn(page)).toBeUndefined();
  expect(messages).toEqual([]);
  expect(requests).toContain(address);
  expect(requests).toContain(`${address}review-package.json`);
  expect(requests.some((url) => url.endsWith('.js'))).toBe(true);
  expect(requests.some((url) => url.endsWith('.css'))).toBe(true);
  expect(requests.filter((url) => !url.startsWith(address))).toEqual([]);
});

test('the page works by keyboard alone, with a visible focus', async ({ page }) => {
  await page.goto(address);

  const stops = page.locator(':is(a, button, summary, [tabindex="0"]):visible');

  await expect(stops).toHaveCount(SECTIONS.length + 1 + 5 + 1 + 3);

  for (const { hash, heading } of SECTIONS) {
    await page.goto(`${address}${hash}`);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);

    const reached: string[] = [];

    for (const name of await stops.allTextContents()) {
      await page.keyboard.press('Tab');

      reached.push((await page.locator(':focus').textContent()) ?? '');
      await expect.poll(() => framesOfFocus(page), name).toEqual(['solid 3px']);
    }

    expect(reached).toEqual(await stops.allTextContents());
  }

  await page.goto(address);
  await page.getByRole('link', { name: 'Gaps (2)' }).press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTIONS[2]?.heading ?? '');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(HEAD_BRANCH);
});

test('the installed package holds the page and its licenses, and no source', () => {
  const files = packageFiles();

  expect(existsSync(path.join(installed, 'LICENSE'))).toBe(true);
  expect(files).toContain('dist/page/THIRD-PARTY-NOTICES.md');
  expect(files).toContain('dist/page/index.html');
  expect(
    files.filter((name) => /^(src|test|scripts)\//.test(name) || /(?<!\.d)\.tsx?$/.test(name)),
  ).toEqual([]);
});

test('Ctrl-C ends the command with 0, and the repository is as it was', async () => {
  view?.child.kill('SIGINT');

  expect(await view?.exit).toEqual({ code: 0, signal: null });
  expect(repo === undefined ? [] : await repoState(repo)).toEqual(stateBefore);
});
