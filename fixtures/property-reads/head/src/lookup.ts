import type { Service } from './service';

export function lookup(service: Service, key: keyof Service): unknown {
  return service[key];
}
