import type { UnattributedReason } from './unattributed-reason.js';

export function reasonKey(reason: UnattributedReason): string {
  return `reason:${reason}`;
}

export function symbolKey(qualifiedName: string): string {
  return `symbol:${qualifiedName}`;
}
