import { formatMoney } from './format-money';

export function account(cents: number): string {
  return `account: ${formatMoney(cents)}`;
}
