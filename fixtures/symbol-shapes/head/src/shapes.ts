export interface Shape {
  area: number;
  name: string;
}

export class Base {}

export class Square extends Base { side = 1; }

export function describe(shape: Shape): string {
  return `${shape.name}: ${shape.area}`;
}
