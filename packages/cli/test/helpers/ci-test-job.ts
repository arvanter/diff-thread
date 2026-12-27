import { readFileSync } from 'node:fs';
import path from 'node:path';

const CI_FILE = path.resolve(import.meta.dirname, '../../../../.github/workflows/ci.yml');

export function ciFile(): string {
  return readFileSync(CI_FILE, 'utf8');
}

export function ciTestJob(): string {
  return /^ {2}test:\n((?: {4}.*\n|\n)+)/mu.exec(ciFile())?.[1] ?? '';
}
