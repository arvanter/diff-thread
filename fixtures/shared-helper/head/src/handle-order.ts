import { calculateTotal } from './calculate-total';

export function handleOrder(itemPrices: number[]): string {
  const total = calculateTotal(itemPrices);
  // Fixed: show the total with two decimals, as the receipt does.
  return `Order total: ${total.toFixed(2)}`;
}
