export function total(prices: readonly number[]): number {
  return prices.reduce((sum, price) => sum + price, 0);
}

export function count(prices: readonly number[]): number {
  return prices.length;
}
