import { execFile } from 'node:child_process';
import { lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getUnifiedDiff, resolveRevisions } from '../src/index.js';
import { makeRepo, makeTempDir, useGitConfig, type TestRepo } from './helpers/make-repo.js';

const exec = promisify(execFile);

interface Snapshot {
  diff: string;
  base: Record<string, string>;
  head: Record<string, string>;
}

function readTree(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  const entries = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => (entry.isFile() || entry.isSymbolicLink()) && entry.name !== '.git')
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();

  for (const path of entries) {
    const key = relative(root, path).replace(/\\/g, '/');

    files[key] = lstatSync(path).isSymbolicLink()
      ? `symlink:${readlinkSync(path)}`
      : readFileSync(path).toString('hex');
  }

  return files;
}

const hex = (text: string): string => Buffer.from(text).toString('hex');

async function snapshot(repo: TestRepo): Promise<Snapshot> {
  const revisions = await resolveRevisions({
    repoRoot: repo.dir,
    baseRef: 'pr-base',
    headRef: 'pr-head',
  });

  try {
    return {
      diff: await getUnifiedDiff(revisions),
      base: readTree(revisions.basePath),
      head: readTree(revisions.headPath),
    };
  } finally {
    await revisions.cleanup();
  }
}

const ALGORITHM_BASE = ['a();', '}', 'a();', '', 'b();', 'a();', '', ''];
const ALGORITHM_HEAD = ['{', '', '}', '}', '', '{', 'return x;', '{'];
const INDENT_BASE = ['', 'if (a) {', '', '', 'if (a) {', '}'];
const INDENT_HEAD = ['', 'if (a) {', '', '', 'if (a) {', 'if (a) {', '}'];

const context = (n: number): string =>
  Array.from({ length: 30 }, (_, i) => (i === n ? '' : `line ${String(i)}`)).join('\n');

describe('getUnifiedDiff', { timeout: 120_000 }, () => {
  let repo: TestRepo;
  let restoreConfig: () => Promise<void>;
  let clean: Snapshot;

  beforeAll(async () => {
    restoreConfig = await useGitConfig();
    repo = await makeRepo();
    await repo.write('.gitattributes', '*.ts diff=ts\n*.secret filter=crypt\n');
    await repo.write('notes.secret', 'plain text\n');
    await repo.write('a.ts', `${context(5)}\n${context(20)}\n`);
    await repo.write('old-one.ts', 'export const one = 1;\n'.repeat(20));
    await repo.write('old-two.ts', 'export const two = 2;\n'.repeat(20));
    await repo.write('ünïcode.ts', 'export const u = 1;\n');
    await repo.write('src/rel.ts', 'export const r = 1;\n');
    await repo.write('algorithm.ts', `${ALGORITHM_BASE.join('\n')}\n`);
    await repo.write('indent.ts', `${INDENT_BASE.join('\n')}\n`);
    await repo.commit('base');
    await repo.git('branch', 'pr-base');
    await repo.write(
      'a.ts',
      `${context(5).replace('line 2', 'LINE 2').replace('line 17', 'LINE 17')}\n${context(20).replace('line 25', 'LINE 25')}\n`,
    );
    await repo.write('algorithm.ts', `${ALGORITHM_HEAD.join('\n')}\n`);
    await repo.write('indent.ts', `${INDENT_HEAD.join('\n')}\n`);
    await repo.remove('old-one.ts');
    await repo.remove('old-two.ts');
    await repo.write(
      'new-one.ts',
      `${'export const one = 1;\n'.repeat(19)}export const one = 9;\n`,
    );
    await repo.write(
      'new-two.ts',
      `${'export const two = 2;\n'.repeat(19)}export const two = 3;\n`,
    );
    await repo.write('ünïcode.ts', 'export const u = 2;\n');
    await repo.write('src/rel.ts', 'export const r = 2;\n');
    await repo.commit('head');

    await repo.write('link-target', 'a.ts');

    const linkTarget = await repo.git('hash-object', '-w', '--no-filters', 'link-target');

    await repo.remove('link-target');
    await repo.git('update-index', '--add', '--cacheinfo', `120000,${linkTarget},link.ts`);
    await repo.git('commit', '-m', 'add symlink');
    await repo.git('branch', 'pr-head');
    clean = await snapshot(repo);
  }, 120_000);

  afterAll(async () => {
    await repo.cleanup();
    await restoreConfig();
  });

  it('emits plain git-style extended unified diff', () => {
    expect(clean.diff).not.toContain('\u001b[');
    expect(clean.diff).toContain('diff --git a/a.ts b/a.ts');
    expect(clean.diff).toContain('rename from old-one.ts\nrename to new-one.ts');
    expect(clean.diff).toContain('rename from old-two.ts\nrename to new-two.ts');
    expect(clean.diff).toContain('diff --git a/ünïcode.ts b/ünïcode.ts');
    expect(clean.diff).toContain('diff --git a/src/rel.ts b/src/rel.ts');
    expect(clean.diff).not.toContain('copy from');
    expect(clean.diff).toMatch(/^index [0-9a-f]{40}\.\.[0-9a-f]{40}/m);
    expect(clean.diff).toContain('\n \n');
  });

  it('checks out committed blobs as plain files, without filters or symlinks', () => {
    expect(clean.head['link.ts']).toBe(hex('a.ts'));
    expect(clean.head['notes.secret']).toBe(hex('plain text\n'));
  });

  it('checks out the exact committed bytes', async () => {
    for (const [ref, tree] of [
      ['pr-base', clean.base],
      ['pr-head', clean.head],
    ] as const) {
      for (const [path, content] of Object.entries(tree)) {
        const { stdout } = await exec('git', ['cat-file', 'blob', `${ref}:${path}`], {
          cwd: repo.dir,
          encoding: 'buffer',
        });

        expect(content, `${ref}:${path}`).toBe(stdout.toString('hex'));
      }
    }
  });

  it('uses the histogram algorithm', async () => {
    const algorithmDiff = async (algorithm: string): Promise<string> => {
      const { stdout } = await exec(
        'git',
        [
          'diff',
          '--full-index',
          `--diff-algorithm=${algorithm}`,
          'pr-base',
          'pr-head',
          '--',
          'algorithm.ts',
        ],
        { cwd: repo.dir },
      );

      return stdout;
    };

    const histogram = await algorithmDiff('histogram');

    expect(histogram).not.toBe(await algorithmDiff('myers'));
    expect(clean.diff).toContain(histogram);
  });

  it('gives identical diff text and worktree bytes under hostile user config', async () => {
    const tools = await makeTempDir('hostile');
    const orderFile = join(tools, 'order').replace(/\\/g, '/');
    const attributesFile = join(tools, 'attributes').replace(/\\/g, '/');

    await writeFile(orderFile, 'src/*\nnew-two.ts\n');
    await writeFile(attributesFile, '* text eol=crlf\n');

    const restoreHostile = await useGitConfig([
      '[color]',
      '\tui = always',
      '\tdiff = always',
      '[diff]',
      '\tnoprefix = true',
      '\tmnemonicPrefix = true',
      '\tcontext = 10',
      '\tinterHunkContext = 10',
      '\talgorithm = myers',
      '\tindentHeuristic = false',
      '\trenames = copies',
      '\trenameLimit = 1',
      '\trelative = true',
      '\tsuppressBlankEmpty = true',
      `\torderFile = ${orderFile}`,
      '\texternal = echo EXTERNAL',
      '\tignoreSubmodules = all',
      '[diff "ts"]',
      '\ttextconv = echo TEXTCONV',
      '[filter "crypt"]',
      '\tsmudge = tr a-z A-Z',
      '\trequired = true',
      '[core]',
      '\tquotePath = true',
      '\tautocrlf = true',
      '\teol = crlf',
      '\tabbrev = 12',
      '\tsymlinks = true',
      `\tattributesFile = ${attributesFile}`,
    ]);

    try {
      const plain = await exec('git', ['diff', 'pr-base', 'pr-head'], { cwd: repo.dir });

      expect(plain.stdout).toContain('EXTERNAL');

      const hostile = await snapshot(repo);

      expect(hostile.diff).toBe(clean.diff);
      expect(hostile.base).toEqual(clean.base);
      expect(hostile.head).toEqual(clean.head);
    } finally {
      await restoreHostile();
      await rm(tools, { recursive: true, force: true });
    }
  });

  it('takes attributes and objects only from the two commits', async () => {
    const tools = await makeTempDir('attributes');
    const attributesFile = join(tools, 'attributes').replace(/\\/g, '/');

    await writeFile(attributesFile, '*.ts -diff\n');
    await repo.git('checkout', '-b', 'binary-attributes', 'pr-base');
    await repo.write('.gitattributes', '*.ts -diff\n');
    await repo.commit('mark ts as binary');
    await repo.write('.gitattributes', '*.ts binary\n');

    const blob = await repo.git('rev-parse', 'pr-head:a.ts');
    const replacement = await repo.git('hash-object', '-w', '.gitattributes');

    await repo.git('replace', blob, replacement);

    const restoreHostile = await useGitConfig([
      '[core]',
      `\tattributesFile = ${attributesFile}`,
      '\tbigFileThreshold = 1',
      '[diff "ts"]',
      '\tbinary = true',
    ]);

    try {
      const plain = await exec('git', ['diff', 'pr-base', 'pr-head'], { cwd: repo.dir });

      expect(plain.stdout).toContain('Binary files');

      const hostile = await snapshot(repo);

      expect(hostile.diff).toBe(clean.diff);
      expect(hostile.head).toEqual(clean.head);
    } finally {
      await restoreHostile();
      await repo.git('replace', '-d', blob);
      await repo.git('checkout', '--force', 'main');
      await rm(tools, { recursive: true, force: true });
    }
  });
});
