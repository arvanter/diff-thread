import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Tool, Tools } from '../../src/ui/tool.js';

afterEach(cleanup);

const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const buttons = (): HTMLElement[] => screen.getAllByRole('button');

describe('a button', () => {
  it('is called by its words, or by the name that it is given', () => {
    render(
      <>
        <Tool>Close</Tool>
        <Tool name="Zoom in">+</Tool>
      </>,
    );

    expect(button('Close').textContent).toBe('Close');
    expect(button('Zoom in').textContent).toBe('+');
  });

  it('says whether it is on, and nothing about it when it can’t be', () => {
    render(
      <>
        <Tool isOn>Other links</Tool>
        <Tool isOn={false}>By folder</Tool>
        <Tool>Close</Tool>
      </>,
    );

    expect(buttons().map((each) => each.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      null,
    ]);
  });

  it('does what it is for when it is pressed', () => {
    let count = 0;

    render(
      <Tool
        onPress={() => {
          count += 1;
        }}
      >
        Close
      </Tool>,
    );
    fireEvent.click(button('Close'));

    expect(count).toBe(1);
  });

  it('can be reached while it is off, says why, and does nothing', () => {
    let count = 0;

    render(
      <>
        <Tool
          isOff
          describedBy="why"
          onPress={() => {
            count += 1;
          }}
        >
          Level up
        </Tool>
        <p id="why">This is the highest level.</p>
      </>,
    );

    const off = button('Level up');

    off.focus();
    fireEvent.click(off);

    expect(document.activeElement).toBe(off);
    expect(off.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(off.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      'This is the highest level.',
    );
    expect(count).toBe(0);
  });

  it('says that it is small, that it fills a row and that it is dimmed', () => {
    render(
      <>
        <Tool>Close</Tool>
        <Tool isSmall>Path</Tool>
        <Tool isSmall isFullRow isDimmed={false}>
          Uses src/lib: 2 links
        </Tool>
        <Tool isSmall isFullRow isDimmed>
          Uses src/money: 1 link
        </Tool>
      </>,
    );

    expect(
      buttons().map(({ dataset: { size, isFullRow, isDimmed } }) => [size, isFullRow, isDimmed]),
    ).toEqual([
      [undefined, undefined, undefined],
      ['small', undefined, undefined],
      ['small', 'true', 'false'],
      ['small', 'true', 'true'],
    ]);
  });

  it('stands where it is told to, as large as it is told to be', () => {
    render(
      <>
        <Tool place={{ left: 12, top: 34 }}>Path</Tool>
        <Tool place={{ left: 1, top: 2, width: 300, height: 26 }}>Uses src/lib: 2 links</Tool>
      </>,
    );

    expect(
      buttons().map(({ style: { left, top, width, height } }) => [left, top, width, height]),
    ).toEqual([
      ['12px', '34px', '', ''],
      ['1px', '2px', '300px', '26px'],
    ]);
  });

  it('takes itself out of its row only when it is given a place', () => {
    render(
      <>
        <Tool isSmall>Focus</Tool>
        <Tool isSmall place={{ left: 12, top: 34 }}>
          Path
        </Tool>
      </>,
    );

    expect(buttons().map(({ dataset }) => dataset.isPlaced)).toEqual([undefined, 'true']);
  });

  it('says that it is the one with the focus', () => {
    const focused: Element[] = [];

    render(
      <>
        <Tool>Close</Tool>
        <Tool
          onFocus={(element) => {
            focused.push(element);
          }}
        >
          Path
        </Tool>
      </>,
    );
    fireEvent.focus(button('Close'));
    fireEvent.focus(button('Path'));

    expect(focused).toEqual([button('Path')]);
  });
});

describe('a group of buttons', () => {
  it('has a title that names it', () => {
    render(
      <Tools title="Cards">
        <Tool>Compact</Tool>
      </Tools>,
    );

    expect(screen.getByRole('group', { name: 'Cards' }).textContent).toBe('CardsCompact');
  });

  it('can have a title that is only heard', () => {
    render(
      <Tools title="Zoom" isTitleUnseen>
        <Tool>Whole map</Tool>
      </Tools>,
    );

    expect(screen.getByRole('group', { name: 'Zoom' }).textContent).toBe('Whole map');
  });
});
