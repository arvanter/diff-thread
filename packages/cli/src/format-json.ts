import type { Walkthrough } from '@diffthread/core';
import { printableJson } from './printable.js';

export function formatAsJson(walkthrough: Walkthrough): string {
  return `${printableJson(JSON.stringify(walkthrough, null, 2))}\n`;
}
