export function formatPrice(cents: number): string {
  const dollars = Math.floor(cents / 100);
  const remainder = cents % 100;
  const padded = remainder.toString().padStart(2, '0');

  return `$${dollars}.${padded}`;
}

export function formatCount(count: number): string {
  return count === 1 ? '1 item' : `${count} items in total`;
}
