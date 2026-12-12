import { checkout } from './checkout';
import { log } from './log';

export function audit(): void {
  log(checkout());
}
