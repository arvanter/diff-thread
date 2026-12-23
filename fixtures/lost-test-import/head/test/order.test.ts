import { order } from '../src/order';

export function testOrder(): boolean {
  return order(2) !== undefined;
}
