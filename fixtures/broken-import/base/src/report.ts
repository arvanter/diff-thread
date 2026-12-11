import { describeMissing, type MissingShape } from './missing';
import { fromGone, relayed, starred } from 'relay-pkg';
import { plain } from 'untyped-pkg';

export function report(items: string[]): string {
  return items.join(', ');
}
