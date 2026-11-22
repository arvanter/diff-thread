import { calculateTotal } from './calculate-total';

export function handleOrder(itemPrices: number[]): string {
  const total = calculateTotal(itemPrices);
  return `Order total: ${total}`;
}
