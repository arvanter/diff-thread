import { ping } from './ping';

export function countdown(from: number): number {
  return from > 0 ? countdown(from - 1) : ping(2);
}
