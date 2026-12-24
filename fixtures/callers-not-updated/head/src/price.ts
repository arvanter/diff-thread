export function getPrice(id: string, withTax = true): number {
  const net = id.length * 10;

  return withTax ? net * 1.21 : net;
}
