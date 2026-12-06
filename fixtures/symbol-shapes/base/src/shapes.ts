export interface Shape {
  area: number;
}

export class Base {}

export class Square { side = 1; }

export function legacyArea(shape: Shape): number {
  return shape.area;
}
