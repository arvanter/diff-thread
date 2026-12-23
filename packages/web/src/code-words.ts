import type { SymbolId } from '@diffthread/core/types';
import { nameOf } from './model/names.js';
import type { Place } from './model/places.js';
import { visible } from './visible.js';

export interface NameWords {
  /** Before the name, for a part of a file or a component: `template of`. */
  part?: string;
  name: string;
}

export function nameWords(symbol: SymbolId): NameWords {
  const { part, text } = nameOf(symbol);

  return { ...(part === undefined ? {} : { part: `${part} of` }), name: visible(text) };
}

/** For a label or an attribute, which can't hold the `CodeName` component. */
export function nameInWords(symbol: SymbolId): string {
  const { part, name } = nameWords(symbol);

  return part === undefined ? name : `${part} ${name}`;
}

export function pathAndLine({ filePath, line }: Place): string {
  return visible(line === undefined ? filePath : `${filePath}:${String(line)}`);
}

export function splitAfterDots(name: string): string[] {
  return name.split(/(?<=\.)/u);
}
