import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoundButton, RoundSign } from '../../src/ui/round-button.js';

afterEach(cleanup);

function show(sign: RoundSign = RoundSign.plus): {
  button: HTMLElement;
  onPress: ReturnType<typeof vi.fn>;
} {
  const onPress = vi.fn();

  render(
    <RoundButton
      id="round"
      sign={sign}
      name="Open Folder"
      place={{ left: 85, top: -15 }}
      onPress={onPress}
      onFocus={vi.fn()}
    />,
  );

  return { button: screen.getByRole('button', { name: 'Open Folder' }), onPress };
}

describe('a round button', () => {
  it('has its name also for the mouse, and stands where it is told to', () => {
    const { button } = show();

    expect(button.title).toBe('Open Folder');
    expect([button.id, button.style.left, button.style.top]).toEqual(['round', '85px', '-15px']);
  });

  it('draws a plus or a minus, and no character', () => {
    const drawn = [RoundSign.plus, RoundSign.minus].map((sign) => {
      const { button } = show(sign);
      const path = button.querySelector('path')?.getAttribute('d');

      expect(button.textContent).toBe('');
      cleanup();

      return path;
    });

    expect(drawn).toEqual(['M1 6h10M6 1v10', 'M1 6h10']);
  });

  it('counts a press once, also a double one', () => {
    const { button, onPress } = show();

    fireEvent.click(button, { detail: 1 });
    fireEvent.click(button, { detail: 2 });

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('takes a key that is held for one press, and leaves other keys alone', () => {
    const { button } = show();

    const isTaken = (key: string, repeat: boolean): boolean => {
      const event = createEvent.keyDown(button, { key, repeat });

      fireEvent(button, event);

      return event.defaultPrevented;
    };

    expect(isTaken('Enter', false)).toBe(false);
    expect(isTaken('Enter', true)).toBe(true);
    expect(isTaken('Tab', true)).toBe(false);
  });
});
