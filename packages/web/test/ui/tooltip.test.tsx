import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IconButton } from '../../src/ui/icon-button.js';
import { IconSign } from '../../src/ui/icons.js';
import { found } from '../helpers/found.js';
import { SHARED_PARTS } from '../helpers/parts.js';

/** jsdom goes by the last thing that a test did, and here all focus is by the keyboard. */
function focusByKeyboard(): void {
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector) {
    return selector === ':focus-visible'
      ? this === document.activeElement
      : this.closest(selector) === this;
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  focusByKeyboard();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const REST = 1000;

const tooltip = (): HTMLElement | null => document.querySelector(SHARED_PARTS.tooltip);
const button = (): HTMLElement => screen.getByRole('button');

function rest(): void {
  fireEvent.pointerEnter(button());
  act(() => {
    vi.advanceTimersByTime(REST);
  });
}

function show(props: Partial<Parameters<typeof IconButton>[0]> = {}): ReturnType<typeof vi.fn> {
  const onPress = vi.fn();

  render(<IconButton icon={IconSign.close} name="Close" onPress={onPress} {...props} />);

  return onPress;
}

/** What the browser would say of the place of the button, and of the size of the words. */
function placed(ofButton: Partial<DOMRect>, ofWords: Partial<DOMRect>): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const box = this.matches(SHARED_PARTS.tooltip) ? ofWords : ofButton;

    return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, ...box } as DOMRect;
  });
}

describe('the words of a button with only an icon', () => {
  it('come when the pointer rests on it, and not when it only passes', () => {
    show();
    fireEvent.pointerEnter(button());

    expect(tooltip()).toBeNull();

    fireEvent.pointerLeave(button());
    act(() => {
      vi.advanceTimersByTime(REST);
    });

    expect(tooltip()).toBeNull();

    rest();

    expect(tooltip()?.textContent).toBe('Close');

    fireEvent.pointerLeave(button());

    expect(tooltip()).toBeNull();
  });

  it('don’t come back when the pointer only passes a button that has the focus', () => {
    show();
    act(() => {
      button().focus();
    });
    fireEvent.keyDown(button(), { key: 'Escape' });
    fireEvent.pointerEnter(button());
    fireEvent.pointerLeave(button());
    act(() => {
      vi.advanceTimersByTime(REST);
    });

    expect(tooltip()).toBeNull();
  });

  it('come at once when the keyboard reaches it, and go when it leaves', () => {
    show();
    act(() => {
      button().focus();
    });

    expect(tooltip()?.textContent).toBe('Close');

    act(() => {
      button().blur();
    });

    expect(tooltip()).toBeNull();
  });

  it('stay as long as the pointer or the focus is there, also with the pointer on them', () => {
    show();
    rest();
    act(() => {
      button().focus();
    });
    fireEvent.pointerLeave(button());

    expect(tooltip()).not.toBeNull();

    fireEvent.pointerEnter(button());
    act(() => {
      button().blur();
    });

    expect(tooltip()).not.toBeNull();

    fireEvent.pointerLeave(button(), { relatedTarget: tooltip() });

    expect(tooltip()).not.toBeNull();

    fireEvent.pointerLeave(found(tooltip() ?? undefined));

    expect(tooltip()).toBeNull();
  });

  it('stay beside the button when the page scrolls under the focus', () => {
    const words = { width: 120, height: 30 };

    placed({ left: 300, top: 300, bottom: 336, width: 36 }, words);
    show();
    act(() => {
      button().focus();
    });
    placed({ left: 300, top: 100, bottom: 136, width: 36 }, words);
    fireEvent.scroll(document);

    expect(parseFloat(found(tooltip() ?? undefined).style.top)).toBe(136);
  });

  it('go with a press, and with Escape, which still does what it did', () => {
    const onEscape = vi.fn();
    const onPress = show();

    document.addEventListener('keydown', onEscape);
    rest();
    fireEvent.click(button());

    expect(tooltip()).toBeNull();
    expect(onPress).toHaveBeenCalledTimes(1);

    act(() => {
      button().focus();
    });
    fireEvent.keyDown(button(), { key: 'Escape' });
    document.removeEventListener('keydown', onEscape);

    expect(tooltip()).toBeNull();
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it('are heard once: they are the name, and only what is more describes it', () => {
    show({ more: 'The file isn’t on this computer.', isOff: true });
    act(() => {
      button().focus();
    });

    const described = document.getElementById(button().getAttribute('aria-describedby') ?? '');

    expect(button().getAttribute('aria-label')).toBe('Close');
    expect(tooltip()?.getAttribute('aria-hidden')).toBe('true');
    expect(tooltip()?.textContent).toContain('The file isn’t on this computer.');
    expect(described?.textContent).toBe('The file isn’t on this computer.');
    expect(described?.closest('[aria-hidden]')).toBeNull();
  });

  it('describe nothing when there is nothing more to say', () => {
    show();

    expect(button().getAttribute('aria-describedby')).toBeNull();
    expect(button().title).toBe('');
  });

  it('stand below the button, inside the window, and above it where there is no room', () => {
    const words = { width: 120, height: 30 };

    vi.stubGlobal('innerWidth', 1000);
    vi.stubGlobal('innerHeight', 600);
    placed({ left: 960, right: 996, top: 10, bottom: 46, width: 36 }, words);
    show();
    act(() => {
      button().focus();
    });

    expect(parseFloat(found(tooltip() ?? undefined).style.top)).toBe(46);
    expect(parseFloat(found(tooltip() ?? undefined).style.left)).toBeLessThanOrEqual(880);

    cleanup();
    placed({ left: 0, right: 36, top: 560, bottom: 596, width: 36 }, words);
    show();
    act(() => {
      button().focus();
    });

    expect(parseFloat(found(tooltip() ?? undefined).style.top)).toBe(530);
    expect(parseFloat(found(tooltip() ?? undefined).style.left)).toBeGreaterThanOrEqual(0);
    vi.unstubAllGlobals();
  });
});
