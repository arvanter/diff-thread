import { orders } from './orders';

export function stock(id: string, depth: number): number {
  return depth > 0 ? orders(id, depth - 1) : 0;
}
