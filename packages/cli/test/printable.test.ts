import { describe, expect, it } from 'vitest';
import { printable } from '../src/printable.js';

const WRITTEN_OUT_AS_ON_THE_PAGE = [
  0x061c, 0x200e, 0x200f, 0x2028, 0x2029, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067,
  0x2068, 0x2069,
];

describe('printable', () => {
  it('writes out each character that changes the direction of the text or starts a line, as the page does', () => {
    const text = String.fromCodePoint(...WRITTEN_OUT_AS_ON_THE_PAGE);

    expect(printable(text)).toBe(
      WRITTEN_OUT_AS_ON_THE_PAGE.map((code) => `\\u{${code.toString(16)}}`).join(''),
    );
  });

  it('leaves letters of any script, emoji, backslashes and other invisible characters as they are', () => {
    const text = [
      'caf\u00e9 \u05e9\u05dc\u05d5\u05dd \u0645\u0631\u062d\u0628\u0627 C:\\new\\u{202e}',
      '\u{1f468}\u200d\u{1f469}\u200d\u{1f467} \u00a0\u061b\u200b\u2010\u2027\u202f\u2065\u206a',
    ].join(' ');

    expect(printable(text)).toBe(text);
  });
});
