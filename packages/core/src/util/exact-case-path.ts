import { errorCode } from './error-code.js';

export type ListDirectory = (dir: string) => readonly string[];

const MISSING_CODES: readonly (string | undefined)[] = ['ENOENT', 'ENOTDIR'];

function sameName(listed: string, wanted: string): boolean {
  return listed.normalize('NFC') === wanted.normalize('NFC');
}

function listOrMissing(dir: string, listDirectory: ListDirectory): readonly string[] | undefined {
  try {
    return listDirectory(dir);
  } catch (error) {
    if (MISSING_CODES.includes(errorCode(error))) {
      return undefined;
    }

    throw error;
  }
}

export function findWithExactCase(
  root: string,
  relativePath: string,
  listDirectory: ListDirectory,
): string | undefined {
  const found: string[] = [];

  for (const segment of relativePath.split('/')) {
    const listed = listOrMissing([root, ...found].join('/'), listDirectory)?.find((name) =>
      sameName(name, segment),
    );

    if (listed === undefined) {
      return undefined;
    }

    found.push(listed);
  }

  return found.join('/');
}
