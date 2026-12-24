import { formatMoney } from './format-money';

export function product(cents: number): string {
  return `product: ${formatMoney(cents)}`;
}
