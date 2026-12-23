import { getPrice } from './price';

export function checkout(id: string): string {
  return `Total: ${getPrice(id)}`;
}
