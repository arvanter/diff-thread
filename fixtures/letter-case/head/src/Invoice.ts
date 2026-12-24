import { count, total } from './Basket';

const SEPARATOR = '\n';

function row(label: string, value: number): string {
  return `${label.padEnd(10)}${value.toFixed(2)}`;
}

export function invoice(prices: readonly number[]): string {
  const rows = [row('Items', count(prices)), row('To pay', total(prices))];

  return rows.join(SEPARATOR);
}
