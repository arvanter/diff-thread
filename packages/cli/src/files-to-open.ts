import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import type { FileCode } from '@diffthread/core';
import { isInside } from './is-inside.js';

export const OnDisk = {
  same: 'same',
  differs: 'differs',
  missing: 'missing',
  outside: 'outside',
} as const;

export type OnDisk = (typeof OnDisk)[keyof typeof OnDisk];

/** What the reviewer's own copy of a file is, next to the code that is reviewed. */
export type FileOnDisk =
  | {
      state: typeof OnDisk.same | typeof OnDisk.differs;
      /** Where it really is, with links followed. */
      path: string;
    }
  | { state: typeof OnDisk.missing | typeof OnDisk.outside };

export interface FileToOpen {
  lineCount: number;
  onDisk: () => Promise<FileOnDisk>;
}

/** By their index in the package; empty for a file without the text of its new code. */
export type FilesToOpen = readonly (FileToOpen | undefined)[];

/** Every `\n` can be `\r\n` on disk, and a byte order mark takes three bytes. */
function mostBytesOf(text: string): number {
  return 2 * Buffer.byteLength(text) + 3;
}

function comparable(text: string): string {
  return text.replaceAll('\r\n', '\n');
}

async function realPlace(place: string): Promise<string | undefined> {
  try {
    return await realpath(place);
  } catch {
    return undefined;
  }
}

async function isSameText(file: string, size: number, text: string): Promise<boolean> {
  return (
    size <= mostBytesOf(text) &&
    comparable(new TextDecoder().decode(await readFile(file))) === comparable(text)
  );
}

async function lookOnDisk(repoRoot: string, filePath: string, text: string): Promise<FileOnDisk> {
  const [root, file] = await Promise.all([
    realPlace(repoRoot),
    realPlace(path.join(repoRoot, ...filePath.split('/'))),
  ]);

  if (root === undefined || file === undefined) {
    return { state: OnDisk.missing };
  }

  if (!isInside(root, file)) {
    return { state: OnDisk.outside };
  }

  const found = await stat(file);

  if (!found.isFile()) {
    return { state: OnDisk.missing };
  }

  const isSame = await isSameText(file, found.size, text);

  return { state: isSame ? OnDisk.same : OnDisk.differs, path: file };
}

function countLines(text: string): number {
  const lines = text.split('\n').length;

  return text.endsWith('\n') ? lines - 1 : lines;
}

export function filesToOpen(sources: readonly FileCode[], repoRoot: () => string): FilesToOpen {
  return sources.map(({ head }) =>
    head === undefined || !('text' in head)
      ? undefined
      : {
          lineCount: countLines(head.text),
          onDisk: async () => lookOnDisk(repoRoot(), head.filePath, head.text),
        },
  );
}
