export function price(amount: number): number {
  return round(amount * 1.2);
}

function round(value: number): number {
  return Math.round(value);
}
