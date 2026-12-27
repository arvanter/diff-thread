/// <reference lib="dom" />
import type { Page } from '@playwright/test';

/**
 * How far the nearest color in a picture is from the one that is looked for, given as `rgb(…)`: 0 when it is
 * there. `reader` is an empty page, because the page of a review refuses pictures from elsewhere.
 */
export async function nearestTo(color: string, picture: Buffer, reader: Page): Promise<number> {
  return reader.evaluate(
    async ({ data, wanted }) => {
      const image = new Image();

      image.src = `data:image/png;base64,${data}`;
      await image.decode();

      const context = new OffscreenCanvas(image.width, image.height).getContext('2d');

      if (context === null) {
        throw new Error('No canvas to read the picture with');
      }

      context.drawImage(image, 0, 0);

      const { data: pixels } = context.getImageData(0, 0, image.width, image.height);
      const parts = Array.from(wanted.matchAll(/[\d.]+/g), Number).slice(0, 3);
      const distances = Array.from({ length: pixels.length / 4 }, (_, at) =>
        Math.hypot(...parts.map((part, index) => part - (pixels[4 * at + index] ?? NaN))),
      );

      return Math.min(...distances);
    },
    { data: picture.toString('base64'), wanted: color },
  );
}
