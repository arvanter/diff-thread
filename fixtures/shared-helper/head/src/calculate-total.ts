export function calculateTotal(amounts: number[]): number {
  // Fixed: round to 2 decimal places to avoid floating-point drift in totals.
  return Math.round(amounts.reduce((sum, n) => sum + n, 0) * 100) / 100;
}
