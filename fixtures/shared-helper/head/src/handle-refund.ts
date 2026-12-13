import { calculateTotal } from './calculate-total';

export function handleRefund(refundAmounts: number[]): string {
  const total = calculateTotal(refundAmounts);
  // Fixed: refunds are shown as negative amounts.
  return `Refund total: -${total.toFixed(2)}`;
}
