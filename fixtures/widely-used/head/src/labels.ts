import { currency } from './currency';
import { pad } from './pad';
import type { Money } from './money';

export function priceLabel(money: Money): string {
  return pad(`${money.cents} ${currency()}`);
}

export function taxLabel(money: Money): string {
  return pad(`tax ${money.cents} ${currency()}`);
}

export function totalLabel(money: Money): string {
  return `total ${money.cents} ${currency()}`;
}
