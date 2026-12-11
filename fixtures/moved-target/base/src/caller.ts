import { gone } from './gone';
import { helper } from './old-helper';

export function legacy(): number {
  return helper() + gone();
}

export function current(): number {
  return 3;
}
