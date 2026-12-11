import { describeMissing, type MissingShape } from './missing';
import { fromGone, relayed, starred } from 'relay-pkg';
import { plain } from 'untyped-pkg';

export function report(items: string[], shape: MissingShape): string {
  const parts = items.map((item) => item.trim());

  return [describeMissing(parts, shape), fromGone(), relayed(), starred(), plain()].join(', ');
}
