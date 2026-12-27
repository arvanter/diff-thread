/// <reference lib="dom" />
import type { Locator, Page } from '@playwright/test';

/** The longest straight piece of a line, in pixels of the page, and its color. */
export interface StraightPiece {
  from: { x: number; y: number };
  to: { x: number; y: number };
  color: string;
}

interface PiecesInPicture {
  pieces: readonly StraightPiece[];
  /** Pixels of the picture for each of the page. */
  scale: number;
}

/** Room for an arrowhead or a dot, which aren't part of the line. */
const ENDS = 16;

/** Level or upright. */
export async function longestPiece(line: Locator): Promise<StraightPiece> {
  return line.evaluate((element, ends) => {
    const path = element as SVGPathElement;
    const corners = Array.from(path.getAttribute('d')?.matchAll(/[MLQ][^MLQ]+/g) ?? [], ([part]) =>
      part
        .slice(1)
        .split(/[ ,]|(?=-)/)
        .filter((each) => each !== '')
        .map(Number),
    );
    const points = corners.map((numbers) => numbers.slice(-2));
    const pieces = corners.slice(1).flatMap((numbers, index) => {
      const [x1 = NaN, y1 = NaN] = points[index] ?? [];
      const [x2 = NaN, y2 = NaN] = numbers;

      return numbers.length === 2 && (x1 === x2 || y1 === y2) ? [{ x1, y1, x2, y2 }] : [];
    });
    const lengthOf = ({ x1, y1, x2, y2 }: (typeof pieces)[number]): number =>
      Math.abs(x2 - x1) + Math.abs(y2 - y1);
    const longest = pieces.reduce((best, each) => (lengthOf(each) > lengthOf(best) ? each : best));
    const matrix = path.getScreenCTM() ?? new DOMMatrix();
    const across = Math.sign(longest.x2 - longest.x1) * ends;
    const down = Math.sign(longest.y2 - longest.y1) * ends;

    const onScreen = (x: number, y: number): { x: number; y: number } => {
      const point = new DOMPoint(x, y).matrixTransform(matrix);

      return { x: point.x, y: point.y };
    };

    return {
      from: onScreen(longest.x1 + across, longest.y1 + down),
      to: onScreen(longest.x2 - across, longest.y2 - down),
      color: getComputedStyle(path).stroke,
    };
  }, ENDS);
}

/**
 * For each piece how wide its line is at each pixel along it, in pixels of the picture: 0 in a gap. `reader`
 * is an empty page, because the page of a review refuses pictures from elsewhere.
 */
export async function widthsAlong(
  reader: Page,
  picture: Buffer,
  { pieces, scale }: PiecesInPicture,
): Promise<number[][]> {
  return reader.evaluate(
    async ({ data, found, perPixel }) => {
      const image = new Image();

      image.src = `data:image/png;base64,${data}`;
      await image.decode();

      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext('2d');

      if (context === null) {
        throw new Error('No canvas to read the picture with');
      }

      context.drawImage(image, 0, 0);

      const pixels = context.getImageData(0, 0, image.width, image.height).data;

      const colorAt = (x: number, y: number): number[] => {
        const at = 4 * (y * image.width + x);

        return [...pixels.slice(at, at + 3)];
      };

      return found.map(({ from, to, color }) => {
        const [start, end] = [from, to].map(({ x, y }) => ({ x: x * perPixel, y: y * perPixel }));

        if (start === undefined || end === undefined) {
          throw new Error('A piece without ends');
        }

        const full = Array.from(color.matchAll(/\d+/g), Number).slice(0, 3);
        const isLevel = Math.abs(end.x - start.x) > Math.abs(end.y - start.y);
        const [first, last] = (isLevel ? [start.x, end.x] : [start.y, end.y]).sort((a, b) => a - b);
        const middle = Math.floor(isLevel ? start.y : start.x);
        const around = 8;
        const ground = isLevel
          ? colorAt(Math.floor(start.x), middle - around)
          : colorAt(middle - around, Math.floor(start.y));
        const whole = full.map((part, index) => part - (ground[index] ?? NaN));
        const shareOf = (found: number[]): number =>
          whole.reduce((sum, part, i) => sum + part * ((found[i] ?? NaN) - (ground[i] ?? NaN)), 0) /
          whole.reduce((sum, part) => sum + part * part, 0);
        const alongs = Array.from(
          { length: Math.floor(last ?? NaN) - Math.ceil(first ?? NaN) },
          (_, index) => Math.ceil(first ?? NaN) + index,
        );

        return alongs.map((along) =>
          Array.from({ length: 2 * around - 1 }, (_, index) => middle - around + 1 + index)
            .map((beside) => shareOf(isLevel ? colorAt(along, beside) : colorAt(beside, along)))
            .reduce((sum, share) => sum + share, 0),
        );
      });
    },
    { data: picture.toString('base64'), found: pieces, perPixel: scale },
  );
}
