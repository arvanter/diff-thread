import type { Dirent } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { ReviewPackage } from '@diffthread/core';

export interface PageFile {
  body: Buffer;
  contentType: string;
}

/** The page's files by their name relative to the page folder, with forward slashes. */
export type PageFiles = ReadonlyMap<string, PageFile>;

export const PAGE_ENTRY = 'index.html';

/** The name the page asks for the review package by. */
export const PACKAGE_ENTRY = 'review-package.json';

const JSON_CONTENT_TYPE = 'application/json; charset=utf-8';

const CONTENT_TYPES: Readonly<Partial<Record<string, string>>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.json': JSON_CONTENT_TYPE,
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

  if (files.has(PACKAGE_ENTRY)) {
    throw new Error(
      `${PACKAGE_ENTRY} is the name of the review package, so no page file can have it`,
    );
  }

  return files;
}

export function jsonFile(content: ReviewPackage | string | readonly (string | null)[]): PageFile {
  return { body: Buffer.from(JSON.stringify(content)), contentType: JSON_CONTENT_TYPE };
}

export function withReviewPackage(files: PageFiles, reviewPackage: ReviewPackage): PageFiles {
  return new Map([...files, [PACKAGE_ENTRY, jsonFile(reviewPackage)]]);
}
