import type { Service } from './service';

export function guard(service: Service): boolean {
  return service.limit !== undefined;
}
