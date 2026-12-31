import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LineLabel } from '../../../src/map/pick/line-label.js';
import styles from '../../../src/map/pick/line-label.module.css';
import type { PlacedWords } from '../../../src/map/pick/line-words.js';
import { LinkWay } from '../../../src/model/link-way.js';
import { SHARED_PARTS } from '../../helpers/parts.js';
import { rulesOf, styled } from '../../helpers/styled.js';

const IN = { text: '4 use it', way: LinkWay.in };
const OUT = { text: 'it uses 3', way: LinkWay.out };
const WORDS: PlacedWords = {
  parts: [IN, OUT],
  isInRow: true,
  x: 163.3,
  y: 89,
  width: 154.975,
  height: 22,
};

afterEach(cleanup);

function show(words: Partial<PlacedWords> = {}): HTMLElement | null {
  render(<LineLabel {...WORDS} {...words} />);

  return document.querySelector(SHARED_PARTS.wordsOnLine);
}

function partsOf(label: Element | null): (string | null)[][] {
  return [...(label?.children ?? [])].map((part) => [
    part.getAttribute('data-way'),
    part.textContent,
  ]);
}

describe('the words on a line', () => {
  it.each([
    ['one for what uses the pick', [IN], [['in', '4 use it']]],
    ['one for what the pick uses', [OUT], [['out', 'it uses 3']]],
    [
      'both of them',
      [IN, OUT],
      [
        ['in', '4 use it'],
        ['out', 'it uses 3'],
      ],
    ],
  ])('have a part for each direction, here %s', (_, parts, said) => {
    expect(partsOf(show({ parts }))).toEqual(said);
  });

  it('say whether they stand side by side or one above the other', () => {
    const sayIt = [true, false].map((isInRow) => {
      const said = show({ isInRow })?.getAttribute('data-is-in-row');

      cleanup();

      return said;
    });

    expect(sayIt).toEqual(['true', 'false']);
  });

  it('have their number in a part of its own, which can stand below the word', () => {
    const [part] = show({ parts: [{ text: 'referenced by 4', way: LinkWay.in }] })?.children ?? [];

    expect([...(part?.children ?? [])].map(({ textContent }) => textContent)).toEqual([
      'referenced',
      'by 4',
    ]);
    expect(part?.textContent).toBe('referenced by 4');
  });

  it('have the place and the size that were counted', () => {
    const { left, top, width, height } = show()?.style ?? {};

    expect([left, top, width, height]).toEqual(['163.3px', '89px', '154.975px', '22px']);
  });

  it('aren’t read out, because the name of the line says them', () => {
    expect(show()?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('the look of the words on a line', () => {
  function showStyled(isInRow = true): HTMLElement {
    const { container } = render(
      <>
        <style>{rulesOf('map/pick/line-label.module.css', styles)}</style>
        <LineLabel {...WORDS} isInRow={isInRow} />
      </>,
    );

    return container.querySelector<HTMLElement>(SHARED_PARTS.wordsOnLine) ?? container;
  }

  it('has the color of its direction for each part', () => {
    const colors = [...showStyled().children].map((part) => styled(part, ['color']));

    expect(colors).toEqual([['var(--in)'], ['var(--out)']]);
  });

  it.each([
    [{}, ['var(--text-body)', 'var(--text-body-line)', '']],
    [{ isSmall: true }, ['var(--text-label)', 'var(--text-label-line)', '']],
    [{ isBroken: true }, ['var(--text-body)', 'var(--text-body-line)', 'column']],
  ])('has the letters and the rows that it was counted with: %o', (look, [size, line, rows]) => {
    const { container } = render(
      <>
        <style>{rulesOf('map/pick/line-label.module.css', styles)}</style>
        <LineLabel {...WORDS} {...look} />
      </>,
    );
    const label = container.querySelector(SHARED_PARTS.wordsOnLine) ?? container;
    const part = label.firstElementChild ?? container;

    expect([
      ...styled(label, ['font-size', 'line-height']),
      ...styled(part, ['flex-direction']),
    ]).toEqual([size, line, rows]);
  });

  it('has the ground of the map, stays on one row and lets a press through', () => {
    const names = ['background', 'white-space', 'pointer-events'];

    expect(styled(showStyled(), names)).toEqual(['var(--bg)', 'nowrap', 'none']);
  });

  it.each([
    [true, ''],
    [false, 'column'],
  ])('puts one part above the other only without room in a row: %s', (isInRow, direction) => {
    expect(styled(showStyled(isInRow), ['display', 'flex-direction'])).toEqual(['flex', direction]);
  });
});
