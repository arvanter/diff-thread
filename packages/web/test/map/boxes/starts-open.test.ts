import { describe, expect, it, vi } from 'vitest';
import type { Size } from '../../../src/map/card-text.js';
import { startsOpen } from '../../../src/map/boxes/starts-open.js';

const size = (width: number, height: number) => (): Size => ({ width, height });

/** As large as its files, unless their area is given. */
const box = (
  width: number,
  height: number,
  areaOfFiles = width * height,
): Parameters<typeof startsOpen>[0][number] => ({ areaOfFiles, sizeOf: size(width, height) });

describe('a change that can be read at once', () => {
  it.each([
    { width: 2232, height: 960, isSmall: true },
    { width: 2244, height: 960, isSmall: false },
    { width: 2232, height: 972, isSmall: false },
  ])('is told by its whole map, $width × $height', ({ width, height, isSmall }) => {
    expect(startsOpen([box(100, 100)], size(width, height))).toBe(isSmall);
  });

  it('is not one with too much for the room in its files, and no box is worked out for it', () => {
    const sizeOf = vi.fn(size(100, 100));

    expect(startsOpen([{ areaOfFiles: 2240 * 972, sizeOf }], sizeOf)).toBe(false);
    expect(sizeOf).not.toHaveBeenCalled();
  });

  it.each([
    { what: 'is wider than the room', boxes: [box(2244, 100)] },
    { what: 'is higher than the room', boxes: [box(100, 972)] },
    { what: 'is one too many for the room', boxes: [box(2000, 900, 0), box(700, 600, 0)] },
    { what: 'leaves no room for the files after it', boxes: [box(2000, 900, 100)] },
  ])('is not one with a box that $what, and nothing after it is worked out', ({ boxes }) => {
    const sizeOf = vi.fn(size(100, 100));

    expect(startsOpen([...boxes, { areaOfFiles: 400_000, sizeOf }], sizeOf)).toBe(false);
    expect(sizeOf).not.toHaveBeenCalled();
  });

  it('is not one when its boxes would fit, but not beside each other', () => {
    expect(startsOpen([box(2000, 200), box(2000, 200)], size(4100, 200))).toBe(false);
  });

  it.each([
    { what: 'as wide and as high', width: 580, height: 420, isSmall: true },
    { what: 'one pixel wider', width: 581, height: 420, isSmall: false },
    { what: 'one pixel higher', width: 580, height: 421, isSmall: false },
  ])('is told by the room it is asked for: $what', ({ width, height, isSmall }) => {
    const room = { width: 580 * 0.6 + 48, height: 420 * 0.6 + 48 };

    expect(startsOpen([box(100, 100)], size(width, height), room)).toBe(isSmall);
    expect(startsOpen([box(width, height)], size(100, 100), room)).toBe(isSmall);
  });

  it('is one that has nothing on its map', () => {
    expect(startsOpen([], size(0, 0))).toBe(true);
  });
});
