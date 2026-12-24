import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SourceText } from '../src/source-text.js';
import { visible } from '../src/visible.js';

const HIDDEN = [
  { what: 'a line break and a tab', text: 'a\n\r\tb', shown: 'a\\n\\r\\tb' },
  { what: 'other control characters', text: '\u0000\u001b\u009b', shown: '\\u{0}\\u{1b}\\u{9b}' },
  { what: 'text-direction characters', text: '\u202ea\u2066', shown: '\\u{202e}a\\u{2066}' },
  {
    what: 'invisible characters',
    text: 'a\u200b\ufeff\u3164',
    shown: 'a\\u{200b}\\u{feff}\\u{3164}',
  },
  { what: 'characters past the first plane', text: '\u{e0041}', shown: '\\u{e0041}' },
  { what: 'line and paragraph separators', text: '\u2028\u2029', shown: '\\u{2028}\\u{2029}' },
  { what: 'marks and private characters', text: '\ufff9\ue000', shown: '\\u{fff9}\\u{e000}' },
  { what: 'half a character', text: '\ud83d', shown: '\\u{d83d}' },
];

const PLAIN = ['<img src=x onerror=alert(1)>', '{{ 1 + 1 }}', 'naïve 名前 שלום 😀', '\\u{202e}'];

afterEach(() => {
  cleanup();
});

describe('visible', () => {
  it.each(HIDDEN)('writes out $what', ({ text, shown }) => {
    expect(visible(text)).toBe(shown);
  });

  it('leaves every other character as it is', () => {
    expect(PLAIN.map(visible)).toEqual(PLAIN);
  });
});

describe('SourceText', () => {
  it('shows markup as text, in an element of its own that keeps its direction to itself', () => {
    const { container } = render(<SourceText>{'<b>\u202ex</b>'}</SourceText>);
    const [element] = container.children;

    expect(container.children).toHaveLength(1);
    expect(element?.children).toHaveLength(0);
    expect(element?.textContent).toBe('<b>\\u{202e}x</b>');
    expect([element?.tagName, element?.getAttribute('dir')]).toEqual(['BDI', 'ltr']);
  });
});
