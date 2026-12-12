import { round } from './round';

export type Money = number;

export function price(amount: number): number {
  return round(amount);
}
