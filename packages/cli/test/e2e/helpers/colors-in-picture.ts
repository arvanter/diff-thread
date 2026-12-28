import type { Page } from '@playwright/test';
import { pixelsOf } from './picture.js';

/** How far the nearest color in a picture is from this one, given as `rgb(…)`: 0 when it is there. */
export async function nearestTo(reader: Page, picture: Buffer, color: string): Promise<number> {
  const pixels = await pixelsOf(reader, picture);

  return pixels.evaluate(({ data }, wanted) => {
    const parts = Array.from(wanted.matchAll(/[\d.]+/g), Number).slice(0, 3);
    const distances = Array.from({ length: data.length / 4 }, (_, at) =>
      Math.hypot(...parts.map((part, index) => part - (data[4 * at + index] ?? NaN))),
    );

    return Math.min(...distances);
  }, color);
}
