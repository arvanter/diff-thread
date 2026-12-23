export function price(amount: number): number {
  return round(amount * 1.25);
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
