import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const PACKAGES = path.resolve(import.meta.dirname, '../../../..');
const PACKED = ['vcs-git', 'core', 'cli'];
const INSTALLED = 'DIFFTHREAD_E2E_INSTALLED';
const LONGEST_RUN = 120_000;

async function run(command: string, args: string[], cwd: string): Promise<void> {
  await execFileAsync(command, args, { cwd, timeout: LONGEST_RUN });
}

export async function installPacked(folder: string): Promise<string> {
  const packs = path.join(folder, 'packs');
  const app = path.join(folder, 'app');

  await mkdir(packs);
  await mkdir(app);

  for (const name of PACKED) {
    await run('pnpm', ['pack', '--pack-destination', packs], path.join(PACKAGES, name));
  }

  await writeFile(path.join(app, 'package.json'), '{ "name": "view-e2e", "private": true }\n');
  await run(
    'npm',
    [
      'install',
      '--no-audit',
      '--no-fund',
      '--no-package-lock',
      ...readdirSync(packs).map((name) => path.join(packs, name)),
    ],
    app,
  );

  return path.join(app, 'node_modules', 'diffthread');
}

/** The test files run in processes of their own, which get the environment of the setup. */
export function rememberInstalled(folder: string): void {
  process.env[INSTALLED] = folder;
}

export function installedFolder(): string {
  const folder = process.env[INSTALLED];

  if (folder === undefined) {
    throw new Error('the command is not installed: global-setup.ts has not run');
  }

  return folder;
}

interface Exit {
  code: number | null;
  signal: NodeJS.Signals | null;
}

export interface RunningView {
  child: ChildProcess;
  /** The first line on stdout: the address. */
  printed: Promise<string>;
  exit: Promise<Exit>;
  output: { stdout: string; stderr: string };
}

export interface Refs {
  base: string;
  head: string;
}

export function startView(
  repoRoot: string,
  { base, head }: Refs,
  env: NodeJS.ProcessEnv = {},
): RunningView {
  const installed = installedFolder();
  const manifest = JSON.parse(readFileSync(path.join(installed, 'package.json'), 'utf8')) as {
    bin: Record<string, string>;
  };
  const bin = path.join(installed, manifest.bin.diffthread ?? '');
  const child = spawn(
    process.execPath,
    [bin, 'view', '--base', base, '--head', head, '--no-open'],
    { cwd: repoRoot, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] },
  );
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

export async function stopView({ child, exit }: RunningView): Promise<void> {
  if (child.exitCode === null && child.signalCode === null) {
    child.kill();
    await exit;
  }
}
