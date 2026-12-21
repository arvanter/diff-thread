import type { Dirent } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export interface PageFile {
  body: Buffer;
  contentType: string;
}

/** The page's files by their name relative to the page folder, with forward slashes. */
export type PageFiles = ReadonlyMap<string, PageFile>;

export const PAGE_ENTRY = 'index.html';

const CONTENT_TYPES: Readonly<Partial<Record<string, string>>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const FALLBACK_CONTENT_TYPE = 'application/octet-stream';
const NO_SUCH_FILE = 'ENOENT';

function missingPage(folder: string): Error {
  return new Error(`the page is missing from this installation (no ${PAGE_ENTRY} in ${folder})`);
}

async function listEntries(folder: string): Promise<Dirent[]> {
  try {
    return await readdir(folder, { recursive: true, withFileTypes: true });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === NO_SUCH_FILE) {
      throw missingPage(folder);
    }

    throw error;
  }
}

export async function readPageFiles(folder: string): Promise<PageFiles> {
  const files = new Map<string, PageFile>();

  for (const entry of await listEntries(folder)) {
    if (!entry.isFile()) {
      continue;
    }

    const filePath = path.join(entry.parentPath, entry.name);
    const name = path.relative(folder, filePath).split(path.sep).join('/');

    files.set(name, {
      body: await readFile(filePath),
      contentType: CONTENT_TYPES[path.extname(name)] ?? FALLBACK_CONTENT_TYPE,
    });
  }

  if (!files.has(PAGE_ENTRY)) {
    throw missingPage(folder);
  }

  return files;
}
