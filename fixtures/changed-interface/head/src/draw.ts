import type { Point } from './point';

export function draw(points: Point[]): string {
  return points.map((p) => `(${p.x}, ${p.y}, ${p.z})`).join(' -> ');
}
