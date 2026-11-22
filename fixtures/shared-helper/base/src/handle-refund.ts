import { calculateTotal } from './calculate-total';

export function handleRefund(refundAmounts: number[]): string {
  const total = calculateTotal(refundAmounts);
  return `Refund total: ${total}`;
}
