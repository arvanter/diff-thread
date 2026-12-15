import type { Walkthrough } from '@diffthread/core';

export function formatAsJson(walkthrough: Walkthrough): string {
  return `${JSON.stringify(walkthrough, null, 2)}\n`;
}
