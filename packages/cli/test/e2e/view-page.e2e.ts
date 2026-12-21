import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const execFileAsync = promisify(execFile);
const PACKAGES = path.resolve(import.meta.dirname, '../../..');
const PACKED = ['vcs-git', 'core', 'cli'];

interface Exit {
  code: number | null;
  signal: NodeJS.Signals | null;
}

let folder = '';
let installed = '';
let view: ChildProcess | undefined;
let exited: Promise<Exit> | undefined;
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

function startView(): { child: ChildProcess; printed: Promise<string>; exit: Promise<Exit> } {
  const manifest = JSON.parse(readFileSync(path.join(installed, 'package.json'), 'utf8')) as {
    bin: Record<string, string>;
  };
  const bin = path.join(installed, manifest.bin.diffthread ?? '');
  const child = spawn(process.execPath, [bin, 'view', '--no-open'], {
    cwd: path.dirname(path.dirname(installed)),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const exit = new Promise<Exit>((resolve) => {
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
  let stdout = '';
  let stderr = '';

  child.stderr.on('data', (chunk: Buffer) => {
    stderr += chunk.toString();
  });

  const printed = new Promise<string>((resolve, reject) => {
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();

      if (stdout.includes('\n')) {
        resolve(stdout.slice(0, stdout.indexOf('\n')));
      }
    });
    void exit.then(({ code }) => {
      reject(new Error(`diffthread view exited with ${String(code)} first: ${stderr}`));
    });
  });

  return { child, printed, exit };
}

function packageFiles(): string[] {
  return readdirSync(installed, { recursive: true, encoding: 'utf8' })
    .map((name) => name.split(path.sep).join('/'))
    .filter((name) => !name.startsWith('node_modules/'));
}

test.beforeAll(async () => {
  test.setTimeout(300_000);
  folder = await mkdtemp(path.join(os.tmpdir(), 'diffthread-e2e-'));
  installed = await packAndInstall();

  const started = startView();

  view = started.child;
  exited = started.exit;
  address = await started.printed;
});

test.afterAll(async () => {
  if (view?.exitCode === null && view.signalCode === null) {
    view.kill();
    await exited;
  }

  await rm(folder, { recursive: true, force: true });
});

test('the installed package serves the page offline, accessible in light and dark, and stops on SIGINT', async ({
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

  expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/[A-Za-z0-9_-]{43}\/$/);

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto(address);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('DiffThread');
    await expect(page.locator('main')).toHaveText('');
    await expect(page.locator('main > *')).toHaveCount(0);

    const results = await new AxeBuilder({ page }).analyze();

    expect({
      colorScheme,
      violations: results.violations.map((violation) => violation.id),
    }).toEqual({ colorScheme, violations: [] });
  }

  expect(messages).toEqual([]);
  expect(requests).toContain(address);
  expect(requests.some((url) => url.endsWith('.js'))).toBe(true);
  expect(requests.some((url) => url.endsWith('.css'))).toBe(true);
  expect(requests.filter((url) => !url.startsWith(address))).toEqual([]);

  const files = packageFiles();

  expect(existsSync(path.join(installed, 'LICENSE'))).toBe(true);
  expect(files).toContain('dist/page/THIRD-PARTY-NOTICES.md');
  expect(files).toContain('dist/page/index.html');
  expect(
    files.filter((name) => /^(src|test|scripts)\//.test(name) || /(?<!\.d)\.tsx?$/.test(name)),
  ).toEqual([]);

  view?.kill('SIGINT');
  expect(await exited).toEqual({ code: 0, signal: null });
});
