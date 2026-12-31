import { describe, expect, it } from 'vitest';
import { formatAsJson } from '../src/format-json.js';
import { EMPTY_WALKTHROUGH } from './helpers/empty-review.js';

const withWarning = (warning: string): typeof EMPTY_WALKTHROUGH => ({
  ...EMPTY_WALKTHROUGH,
  metadata: { ...EMPTY_WALKTHROUGH.metadata, warnings: [warning] },
});

describe('formatAsJson', () => {
  it('writes out every character that could steer a terminal, and reads back as the same text', () => {
    const walkthrough = withWarning(
      'a\u001b\u007f\u0085\u009b[31m\u061c\u200e\u2028\u2029\u202e\u2066\u2069.ts',
    );
    const json = formatAsJson(walkthrough);

    expect(json).toContain(
      '"a\\u001b\\u007f\\u0085\\u009b[31m\\u061c\\u200e\\u2028\\u2029\\u202e\\u2066\\u2069.ts"',
    );
    expect(JSON.parse(json)).toEqual(walkthrough);
  });

  it('leaves every other character as JSON writes it', () => {
    const walkthrough = withWarning('caf\u00e9 \u05e9\u05dc\u05d5\u05dd \u{1f600} C:\\new "x"');

    expect(formatAsJson(walkthrough)).toBe(`${JSON.stringify(walkthrough, null, 2)}\n`);
  });
});
