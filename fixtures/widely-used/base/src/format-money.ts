import { currency } from './currency';

export function formatMoney(cents: number): string {
  return `${cents / 100} ${currency()}`;
}
