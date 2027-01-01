import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CheckBox, Checked } from '../../src/ui/check-box.js';

afterEach(cleanup);

describe('a check box for what was reviewed', () => {
  it('says what it marks, and whether that is marked, not marked or in part', () => {
    render(
      <>
        <CheckBox of="pay" checked={Checked.none} onPress={vi.fn()} />
        <CheckBox of="src/pay.ts" checked={Checked.some} onPress={vi.fn()} />
        <CheckBox of="log" checked={Checked.all} onPress={vi.fn()} />
      </>,
    );

    expect(
      screen
        .getAllByRole('button')
        .map((box) => [box.getAttribute('aria-label'), box.getAttribute('aria-pressed')]),
    ).toEqual([
      ['Reviewed: pay', 'false'],
      ['Reviewed: src/pay.ts', 'mixed'],
      ['Reviewed: log', 'true'],
    ]);
  });

  it('has a tick or a dash as a shape, and nothing when it isn’t marked', () => {
    const { container } = render(
      <>
        <CheckBox of="pay" checked={Checked.none} onPress={vi.fn()} />
        <CheckBox of="src/pay.ts" checked={Checked.some} onPress={vi.fn()} />
        <CheckBox of="log" checked={Checked.all} onPress={vi.fn()} />
      </>,
    );
    const shapes = [...container.querySelectorAll('button')].map((box) =>
      box.querySelector('path')?.getAttribute('d'),
    );

    expect(shapes[0]).toBeUndefined();
    expect(shapes[1]).toBeDefined();
    expect(shapes[2]).toBeDefined();
    expect(shapes[1]).not.toBe(shapes[2]);
  });

  it('can have its word beside it, which is its name then', () => {
    render(<CheckBox checked={Checked.none} onPress={vi.fn()} />);

    const box = screen.getByRole('button', { name: 'Reviewed' });

    expect(box.textContent).toBe('Reviewed');
    expect(box.getAttribute('aria-label')).toBeNull();
  });

  it('is no card for what finds cards', () => {
    render(<CheckBox of="pay" checked={Checked.none} onPress={vi.fn()} />);

    expect(screen.getByRole('button').matches('[data-kind], :has([data-kind])')).toBe(false);
  });

  it('counts a double click and a key that is held as one press, and keeps the press to itself', () => {
    const onPress = vi.fn();
    const onBehind = vi.fn();

    render(
      <div onClick={onBehind}>
        <CheckBox of="pay" checked={Checked.none} onPress={onPress} />
      </div>,
    );

    const box = screen.getByRole('button');
    const held = createEvent.keyDown(box, { key: 'Enter', repeat: true });

    fireEvent.click(box, { detail: 1 });
    fireEvent.click(box, { detail: 2 });
    fireEvent(box, held);

    expect(held.defaultPrevented).toBe(true);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onBehind).not.toHaveBeenCalled();
  });
});
