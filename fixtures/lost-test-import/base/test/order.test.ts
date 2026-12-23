import { order } from '../src/order';

export function testOrder(): boolean {
  return order(1) !== undefined;
}
