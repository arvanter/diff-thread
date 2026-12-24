const POUND = '£';

export function priceTag(amount: number): string {
  return `${POUND}${amount.toFixed(2)}`;
}

export function rounded(amount: number): number {
  return Math.floor(amount);
}
