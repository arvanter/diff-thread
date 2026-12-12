import { round } from './round';

export type Money = number | bigint;

export function price(amount: number, rate = 1): number {
  return round(amount * rate);
}
