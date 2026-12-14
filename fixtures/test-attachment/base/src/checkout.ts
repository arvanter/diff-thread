import { total } from './cart';

export function checkout(items: number[]): string {
  return `Total: ${total(items)}`;
}
