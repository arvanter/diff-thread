import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  buildFixtureRepo,
  type FixtureRepo,
} from '../../../core/test/helpers/build-fixture-repo.js';

const execFileAsync = promisify(execFile);
const PACKAGES = path.resolve(import.meta.dirname, '../../..');
const FIXTURE = path.resolve(PACKAGES, '../fixtures/hostile-text');
const PACKED = ['vcs-git', 'core', 'cli'];

const BASE_BRANCH = '<b>base</b>';
const HEAD_BRANCH = '<img/src=x/onerror=hacked=8>';

const SECTIONS = [
  { hash: '#overview', link: 'Overview', heading: HEAD_BRANCH, groups: 4 },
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

interface Exit {
  code: number | null;
  signal: NodeJS.Signals | null;
}

interface RunningView {
  child: ChildProcess;
  printed: Promise<string>;
  exit: Promise<Exit>;
  output: { stdout: string; stderr: string };
}

let folder = '';
let installed = '';
let repo: FixtureRepo | undefined;
let stateBefore: string[] = [];
let view: RunningView | undefined;
let address = '';

async function packAndInstall(): Promise<string> {
  const packs = path.join(folder, 'packs');
  const app = path.join(folder, 'app');

  await mkdir(packs);
  await mkdir(app);

  for (const name of PACKED) {
    await execFileAsync('pnpm', ['pack', '--pack-destination', packs], {
      cwd: path.join(PACKAGES, name),
    });
  }

  await writeFile(path.join(app, 'package.json'), '{ "name": "view-e2e", "private": true }\n');
  await execFileAsync(
    'npm',
    [
      'install',
      '--no-audit',
      '--no-fund',
      '--no-package-lock',
      ...readdirSync(packs).map((name) => path.join(packs, name)),
    ],
    { cwd: app },
  );

  return path.join(app, 'node_modules', 'diffthread');
}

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

function startView(repoRoot: string): RunningView {
  const manifest = JSON.parse(readFileSync(path.join(installed, 'package.json'), 'utf8')) as {
    bin: Record<string, string>;
  };
  const bin = path.join(installed, manifest.bin.diffthread ?? '');
  const refs = ['--base', BASE_BRANCH, '--head', HEAD_BRANCH];
  const child = spawn(process.execPath, [bin, 'view', ...refs, '--no-open'], {
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const exit = new Promise<Exit>((resolve) => {
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
  const output = { stdout: '', stderr: '' };

  child.stderr.on('data', (chunk: Buffer) => {
    output.stderr += chunk.toString();
  });

  const printed = new Promise<string>((resolve, reject) => {
    child.stdout.on('data', (chunk: Buffer) => {
      output.stdout += chunk.toString();

      if (output.stdout.includes('\n')) {
        resolve(output.stdout.slice(0, output.stdout.indexOf('\n')));
      }
    });
    void exit.then(({ code }) => {
      reject(new Error(`diffthread view exited with ${String(code)} first: ${output.stderr}`));
    });
  });

  return { child, printed, exit, output };
}

function packageFiles(): string[] {
  return readdirSync(installed, { recursive: true, encoding: 'utf8' })
    .map((name) => name.split(path.sep).join('/'))
    .filter((name) => !name.startsWith('node_modules/'));
}

function hackedIn(page: Page): Promise<unknown> {
  return page.evaluate(() => (globalThis as { hacked?: unknown }).hacked);
}

async function openGroups(page: Page): Promise<number> {
  const groups = page.locator('summary');
  const count = await groups.count();

  for (let index = 0; index < count; index += 1) {
    await groups.nth(index).press('Enter');
  }

  await expect(page.locator('details:not([open])')).toHaveCount(0);

  return count;
}

test.beforeAll(async () => {
  test.setTimeout(300_000);
  folder = await mkdtemp(path.join(os.tmpdir(), 'diffthread-e2e-'));
  installed = await packAndInstall();
  repo = await buildFixtureRepo(FIXTURE, { installed: 'installed' });

  await gitIn(repo.repoRoot, ['branch', BASE_BRANCH, repo.baseRef]);
  await gitIn(repo.repoRoot, ['branch', HEAD_BRANCH, repo.headRef]);
  stateBefore = await repoState(repo);

  view = startView(repo.repoRoot);
  address = await view.printed;
});

test.afterAll(async () => {
  if (view?.child.exitCode === null && view.child.signalCode === null) {
    view.child.kill();
    await view.exit;
  }

  await repo?.cleanup();
  await rm(folder, { recursive: true, force: true });
});

test('the command says what it is doing, and prints nothing but the address', async () => {
  expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/[A-Za-z0-9_-]{43}\/$/);
  await expect
    .poll(() => view?.output.stderr.split('\n'))
    .toEqual([
      'diffthread: getting the code before and after the change',
      'diffthread: reading the code',
      'diffthread: following what uses what',
      'diffthread: collecting the code to show',
      'diffthread: serving the review page; press Ctrl-C to stop',
      '',
    ]);
  expect(view?.output.stdout).toBe(`${address}\n`);
});

test('every section shows hostile text as text, offline, accessible in light and dark', async ({
  page,
}) => {
  const requests: string[] = [];
  const messages: string[] = [];

  page.on('request', (request) => requests.push(request.url()));
  page.on('console', (message) => messages.push(`${message.type()}: ${message.text()}`));
  page.on('pageerror', (error) => messages.push(`page error: ${error.message}`));
  await page.route('**/*', async (route) =>
    route.request().url().startsWith(address) ? route.continue() : route.abort(),
  );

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
      await expect(page.locator('body :is(img, script, iframe, svg, u, marquee)')).toHaveCount(0);
      expect(await hackedIn(page)).toBeUndefined();
    }

    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTIONS[2]?.heading ?? '');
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

  const stops = page.locator('a, summary');

  await expect(stops).toHaveCount(SECTIONS.length + 4 + 3);

  for (const { hash, heading } of SECTIONS) {
    await page.goto(`${address}${hash}`);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);

    const reached: string[] = [];

    for (const name of await stops.allTextContents()) {
      await page.keyboard.press('Tab');

      const focused = page.locator(':focus');

      reached.push((await focused.textContent()) ?? '');
      await expect(focused, name).toHaveCSS('outline-style', 'solid');
      await expect(focused, name).toHaveCSS('outline-width', '3px');
    }

    expect(reached).toEqual(await stops.allTextContents());
  }

  await page.goto(address);
  await page.getByRole('link', { name: 'Gaps (2)' }).press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(SECTIONS[1]?.heading ?? '');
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
