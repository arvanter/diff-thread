export function calculateTotal(amounts: number[]): number {
  return amounts.reduce((sum, n) => sum + n, 0);
}
