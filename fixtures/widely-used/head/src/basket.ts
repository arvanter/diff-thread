import { formatMoney } from './format-money';

export function basket(cents: number): string {
  return `basket: ${formatMoney(cents)}`;
}
