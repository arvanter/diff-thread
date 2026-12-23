import type { SymbolChange } from '@diffthread/core/types';
import type { ChangedLines } from './changed-lines.js';
import type { Place } from './places.js';

/** A change that is in no story and in no set-aside group. */
export interface UnplacedChange {
  change: SymbolChange;
  place: Place;
  lines: ChangedLines;
}
