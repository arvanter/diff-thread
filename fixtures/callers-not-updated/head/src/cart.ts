import { applyDiscount } from './discount';

export function cartTotal(amounts: number[]): number {
  return applyDiscount(
    amounts.reduce((sum, amount) => sum + amount, 0),
    0.1,
  );
}
