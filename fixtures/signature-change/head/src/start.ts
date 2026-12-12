import { checkout } from './checkout';
import { printAll } from './print-all';

export function start(): string {
  return checkout() + printAll() + '!';
}
