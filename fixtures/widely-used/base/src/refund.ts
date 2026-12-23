import { formatMoney } from './format-money';

export function refund(cents: number): string {
  return `refund: ${formatMoney(cents)}`;
}
