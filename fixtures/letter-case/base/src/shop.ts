import { invoice } from './invoice';

export function checkout(prices: readonly number[]): string {
  return invoice(prices);
}
