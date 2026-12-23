import { tax } from '../src/tax';

export function testTax(): boolean {
  return tax(100) === 20;
}
