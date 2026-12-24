import { formatMoney } from './format-money';

export function invoice(cents: number): string {
  return `invoice: ${formatMoney(cents)}`;
}
