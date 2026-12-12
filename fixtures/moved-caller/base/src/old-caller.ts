import { legacy } from './legacy';

export function run(value: number): number {
  return legacy(value) * 2;
}
