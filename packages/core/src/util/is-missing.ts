import { errorCode } from './error-code.js';

const MISSING_CODES: readonly (string | undefined)[] = ['ENOENT', 'ENOTDIR'];

export function isMissing(error: unknown): boolean {
  return MISSING_CODES.includes(errorCode(error));
}
