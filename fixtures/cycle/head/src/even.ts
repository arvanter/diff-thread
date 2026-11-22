import { isOdd } from './odd';

export function isEven(n: number): boolean {
  // Fixed: negative inputs recursed forever; now normalize to a non-negative value first.
  if (n < 0) return isEven(-n);
  if (n === 0) return true;
  return isOdd(n - 1);
}
