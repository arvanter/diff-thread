import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Chip, ChipButton, ChipKind } from '../../src/ui/chip.js';
import { isDimmed } from '../../src/ui/dimmed.js';

afterEach(cleanup);

const NOTHING = (): void => undefined;
const PLACE = { left: 12, top: 40, width: 192, height: 56, paddingTop: 24 };
const button = (): HTMLElement => screen.getByRole('button');

describe('a chip', () => {
  it('is an item of a list, or a part of a card', () => {
    render(
      <>
        <ul>
          <Chip kind={ChipKind.warning} isItem>
            Unresolved call: 1 piece
          </Chip>
        </ul>
        <p>
          <Chip kind={ChipKind.fact}>Exported</Chip>
        </p>
      </>,
    );

    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Unresolved call: 1 piece',
    ]);
    expect(screen.getByRole('paragraph').textContent).toBe('Exported');
  });

  it('says whether it is a fact or a warning', () => {
    render(
      <>
        <Chip kind={ChipKind.fact}>Exported</Chip>
        <Chip kind={ChipKind.warning}>Unresolved call</Chip>
      </>,
    );

    expect(
      ['Exported', 'Unresolved call'].map((words) => screen.getByText(words).dataset.chip),
    ).toEqual(['fact', 'warning']);
  });
});

describe('a chip to press', () => {
  it('has a name of its own, and what is written out below it as its text', () => {
    render(
      <ChipButton
        name="Circular dependency: a uses b, which uses a again"
        style={PLACE}
        isOn={false}
        isDimmed={false}
        onPress={NOTHING}
        onFocus={NOTHING}
      >
        a → b → a
      </ChipButton>,
    );

    expect(
      screen.getByRole('button', { name: 'Circular dependency: a uses b, which uses a again' })
        .textContent,
    ).toBe('a → b → a');
  });

  it.each([
    { isOn: false, isLeftOut: false, current: null },
    { isOn: true, isLeftOut: false, current: 'true' },
    { isOn: false, isLeftOut: true, current: null },
  ])('says whether it is on: $isOn, and dimmed: $isLeftOut', ({ isOn, isLeftOut, current }) => {
    render(
      <ChipButton
        name="Circular dependency"
        style={PLACE}
        isOn={isOn}
        isDimmed={isLeftOut}
        onPress={NOTHING}
        onFocus={NOTHING}
      >
        a → b → a
      </ChipButton>,
    );

    expect(button().getAttribute('aria-current')).toBe(current);
    expect(button().dataset.isDimmed).toBe(String(isLeftOut));
    expect(button().hasAttribute('aria-pressed')).toBe(false);
  });

  it('does what it is for when it is pressed, and says which one has the focus', () => {
    const calls: unknown[] = [];

    render(
      <ChipButton
        name="Circular dependency"
        style={PLACE}
        isOn={false}
        isDimmed={false}
        onPress={() => {
          calls.push('pressed');
        }}
        onFocus={(focused) => {
          calls.push(focused);
        }}
      >
        a → b → a
      </ChipButton>,
    );
    fireEvent.focus(button());
    fireEvent.click(button());

    expect(calls).toEqual([button(), 'pressed']);
  });
});

describe('what the map leaves out', () => {
  it.each([
    [undefined, undefined, false],
    [true, true, false],
    [true, undefined, false],
    [undefined, true, false],
    [false, undefined, true],
    [undefined, false, true],
    [true, false, true],
  ])(
    'has the fact that is shown: %s, is on the path: %s, is dimmed: %s',
    (hasFact, isOnPath, is) => {
      expect(isDimmed(hasFact, isOnPath)).toBe(is);
    },
  );
});
