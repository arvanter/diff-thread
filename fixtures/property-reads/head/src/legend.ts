import { Color } from './color';

export function legend(): string[] {
  return Object.keys(Color);
}
