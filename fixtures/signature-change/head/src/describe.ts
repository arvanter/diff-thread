import type { Money } from './price';

export function describe(money: Money): string {
  return String(money);
}
