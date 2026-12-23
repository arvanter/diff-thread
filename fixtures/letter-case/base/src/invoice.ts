import { total } from './basket';

export function invoice(prices: readonly number[]): string {
  return `Total: ${String(total(prices))}`;
}
