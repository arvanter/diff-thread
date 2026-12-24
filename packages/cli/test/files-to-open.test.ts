import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { LeftOutReason, type FileCode } from '@diffthread/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OnDisk, filesToOpen, type FileOnDisk } from '../src/files-to-open.js';

const REPO = 'repo';
const TEXT = 'one\ntwo\n';

let folder: string;
let repoRoot: string;

beforeEach(async () => {
  folder = await realpath(await mkdtemp(path.join(os.tmpdir(), 'diffthread-files-')));
  repoRoot = path.join(folder, 'repo');
  await mkdir(repoRoot);
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

function added(filePath: string, text = TEXT): FileCode {
  return { repoId: REPO, head: { filePath, text } };
}

async function put(filePath: string, content: string | Buffer = TEXT): Promise<void> {
  const target = path.join(folder, ...filePath.split('/'));

  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, content);
}

/** Of the only file in a package. */
async function onDisk(source: FileCode, root = repoRoot): Promise<FileOnDisk | undefined> {
  return filesToOpen([source], () => root)[0]?.onDisk();
}

describe('files to open: which there are', () => {
  it('are at the index they have in the package, only with the text of their new code', () => {
    const files = filesToOpen(
      [
        added('src/a.ts'),
        { repoId: REPO, base: { filePath: 'src/gone.ts', text: TEXT } },
        { repoId: REPO, head: { filePath: 'src/large.ts', leftOut: LeftOutReason.tooLarge } },
        {
          repoId: REPO,
          base: { filePath: 'src/old.ts', text: TEXT },
          head: { filePath: 'src/b.ts', text: 'one' },
        },
      ],
      () => repoRoot,
    );

    expect(files.map((file) => file?.lineCount)).toEqual([2, undefined, undefined, 1]);
  });

  it.each([
    { text: '', lineCount: 1 },
    { text: 'one', lineCount: 1 },
    { text: 'one\n', lineCount: 1 },
    { text: 'one\r\ntwo\r\n', lineCount: 2 },
    { text: 'one\rstill one\u2028still one\ntwo', lineCount: 2 },
  ])('have $lineCount lines, as git counts them, with $text', ({ text, lineCount }) => {
    expect(filesToOpen([added('a.ts', text)], () => repoRoot)[0]?.lineCount).toBe(lineCount);
  });
});

describe('files to open: what stands on disk', () => {
  it('is the same code, also with other line endings or a byte order mark', async () => {
    const file = path.join(repoRoot, 'src', 'a.ts');

    for (const [inPackage, content] of [
      [TEXT, TEXT],
      [TEXT, 'one\r\ntwo\r\n'],
      ['one\r\ntwo\r\n', TEXT],
      [TEXT, `\ufeff${TEXT}`],
      ['Grüße 🙂\n', 'Grüße 🙂\n'],
      ['\n', '\ufeff\r\n'],
    ] as const) {
      await put('repo/src/a.ts', content);

      expect(await onDisk(added('src/a.ts', inPackage))).toEqual({
        state: OnDisk.same,
        path: file,
      });
    }
  });

  it('is found in a folder whose name starts with two dots', async () => {
    await put('repo/..data/a.ts');

    expect(await onDisk(added('..data/a.ts'))).toEqual({
      state: OnDisk.same,
      path: path.join(repoRoot, '..data', 'a.ts'),
    });
  });

  it('is something else after any other difference, however large the file became', async () => {
    const file = path.join(repoRoot, 'a.ts');

    for (const content of [
      'one\ntwo',
      'one\n two\n',
      'one\rtwo\r',
      '',
      Buffer.from([0xff, 0xfe, 0x00]),
      Buffer.alloc(3_000_000, 'x'),
    ]) {
      await put('repo/a.ts', content);

      expect(await onDisk(added('a.ts'))).toEqual({ state: OnDisk.differs, path: file });
    }
  });

  it('is nothing when the file or its folder is gone, or a folder has its name', async () => {
    await mkdir(path.join(repoRoot, 'folder.ts'));
    await put('repo/file', TEXT);

    for (const filePath of ['a.ts', 'src/a.ts', 'folder.ts', 'file/a.ts']) {
      expect({ filePath, ...(await onDisk(added(filePath))) }).toEqual({
        filePath,
        state: OnDisk.missing,
      });
    }
  });
});

describe('files to open: links', () => {
  it('that lead out of the repository are not followed, for a file or a folder above it', async () => {
    await put('outside/a.ts');
    await put('repo-too/a.ts');
    await symlink(path.join(folder, 'outside', 'a.ts'), path.join(repoRoot, 'file.ts'));
    await symlink(path.join(folder, 'outside'), path.join(repoRoot, 'src'));
    await symlink(path.join(folder, 'repo-too'), path.join(repoRoot, 'near'));
    await symlink(path.join('..', 'outside', 'a.ts'), path.join(repoRoot, 'relative.ts'));

    for (const filePath of ['file.ts', 'src/a.ts', 'near/a.ts', 'relative.ts', '../outside/a.ts']) {
      expect({ filePath, ...(await onDisk(added(filePath))) }).toEqual({
        filePath,
        state: OnDisk.outside,
      });
    }
  });

  it('that stay in the repository open the file they lead to', async () => {
    await put('repo/src/a.ts');
    await symlink(path.join(repoRoot, 'src'), path.join(repoRoot, 'linked'));

    expect(await onDisk(added('linked/a.ts'))).toEqual({
      state: OnDisk.same,
      path: path.join(repoRoot, 'src', 'a.ts'),
    });
  });

  it('that lead nowhere are nothing', async () => {
    await symlink(path.join(repoRoot, 'gone.ts'), path.join(repoRoot, 'a.ts'));

    expect(await onDisk(added('a.ts'))).toEqual({ state: OnDisk.missing });
  });

  it('to the repository itself are no reason to refuse its files', async () => {
    await put('repo/a.ts');
    await symlink(repoRoot, path.join(folder, 'link-to-repo'));

    expect(await onDisk(added('a.ts'), path.join(folder, 'link-to-repo'))).toEqual({
      state: OnDisk.same,
      path: path.join(repoRoot, 'a.ts'),
    });
  });
});
