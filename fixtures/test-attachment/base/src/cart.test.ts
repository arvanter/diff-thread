import { total, Cart } from './cart';

export function testTotal(): boolean {
  return total([1, 2]) === 3;
}

export function testAdd(): void {
  new Cart().add(1);
}
