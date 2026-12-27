/// <reference lib="dom" />
import type { JSHandle, Page } from '@playwright/test';

/** `reader` is an empty page, because the page of a review refuses pictures from elsewhere. */
export async function pixelsOf(reader: Page, picture: Buffer): Promise<JSHandle<ImageData>> {
  return reader.evaluateHandle(async (data) => {
    const image = new Image();

    image.src = `data:image/png;base64,${data}`;
    await image.decode();

    const context = new OffscreenCanvas(image.width, image.height).getContext('2d');

    if (context === null) {
      throw new Error('No canvas to read the picture with');
    }

    context.drawImage(image, 0, 0);

    return context.getImageData(0, 0, image.width, image.height);
  }, picture.toString('base64'));
}
