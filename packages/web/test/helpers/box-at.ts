import type { Box } from '../../src/map/layout.js';

type Sizes = readonly [width: number, height: number];

export function boxAt(x: number, y: number, [width, height]: Sizes = [240, 120]): Box {
  return { x, y, width, height };
}
