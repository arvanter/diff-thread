import { format } from './format';
import { price } from './price';

export function checkout(): string {
  return format(price(1));
}
