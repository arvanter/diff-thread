import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SourceText } from '../../src/text/source-text.js';
import { visible } from '../../src/text/visible.js';
import { HIDDEN_TEXT } from '../helpers/hidden-text.js';

const HIDDEN = [
  { what: 'a line break and a tab', text: 'a\n\r\tb', shown: 'a\\n\\r\\tb' },
  ...HIDDEN_TEXT,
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
