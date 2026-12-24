import { invoice } from './Invoice';

export function checkout(prices: readonly number[]): string {
  return invoice(prices);
}
