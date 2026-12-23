import { compareCodePoints } from './compare-code-points.js';
import { errorCode } from './error-code.js';

export type ListDirectory = (dir: string) => readonly string[];

const MISSING_CODES: readonly (string | undefined)[] = ['ENOENT', 'ENOTDIR'];

function storedName(listed: readonly string[], wanted: string): string | undefined {
  const forms = listed.filter((name) => name.normalize('NFC') === wanted.normalize('NFC'));

  return forms.includes(wanted) ? wanted : forms.sort(compareCodePoints)[0];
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
    const listed = listOrMissing([root, ...found].join('/'), listDirectory) ?? [];
    const stored = storedName(listed, segment);

    if (stored === undefined) {
      return undefined;
    }

    found.push(stored);
  }

  return found.join('/');
}
