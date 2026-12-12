import {
  legacy,
} from './modern';

export function run(value: number): number {
  return legacy(value) * 2;
}
