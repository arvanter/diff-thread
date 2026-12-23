import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { Walkthrough } from '@diffthread/core/types';

const FIXTURES = path.resolve(import.meta.dirname, '../../../../fixtures');

export const FIXTURE_NAMES = readdirSync(FIXTURES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map(({ name }) => name)
  .sort((a, b) => (a < b ? -1 : 1));

export function walkthroughOfFixture(name: string): Walkthrough {
  return JSON.parse(
    readFileSync(path.join(FIXTURES, name, 'walkthrough.json'), 'utf8'),
  ) as Walkthrough;
}

export function textOfFixture(name: string): string {
  return readFileSync(path.join(FIXTURES, name, 'walkthrough.txt'), 'utf8');
}
