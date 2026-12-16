import { guard } from './guard';
import type { Service } from './service';

export function enter(service: Service): string {
  return guard(service) ? 'in' : 'out';
}
