import { stock } from './stock';

export function orders(id: string, depth: number): number {
  return stock(id, depth) + 1;
}
