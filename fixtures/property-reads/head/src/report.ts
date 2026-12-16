import type { Service } from './service';

export function report({ size }: Service): string {
  return String(size);
}
