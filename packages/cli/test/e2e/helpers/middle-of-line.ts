/// <reference lib="dom" />
import type { Locator } from '@playwright/test';

/** Halfway along a line of the map, on the screen. */
export async function middleOfLine(line: Locator): Promise<{ x: number; y: number }> {
  return line.evaluate((element) => {
    const path = element as SVGPathElement;
    const { x, y } = path.getPointAtLength(path.getTotalLength() / 2);
    const matrix = path.getScreenCTM() ?? new DOMMatrix();
    const point = new DOMPoint(x, y).matrixTransform(matrix);

    return { x: point.x, y: point.y };
  });
}
