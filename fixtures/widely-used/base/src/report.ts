import { formatMoney } from './format-money';

export function report(cents: number): string {
  return `report: ${formatMoney(cents)}`;
}
