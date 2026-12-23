import { SymbolKind, type SymbolId } from '@diffthread/core/types';
import { SYMBOL_WORDS } from '../words.js';

export interface SymbolName {
  part?: string;
  text: string;
}

const PARTS = [SymbolKind.module, SymbolKind.template, SymbolKind.styles].map((kind) => ({
  marker: `<${kind}>`,
  part: SYMBOL_WORDS[kind],
}));

function fileName(filePath: string): string {
  return filePath.slice(filePath.lastIndexOf('/') + 1);
}

export function nameOf({ filePath, qualifiedName }: SymbolId): SymbolName {
  const whole = PARTS.find(({ marker }) => qualifiedName === marker);

  if (whole !== undefined) {
    return { part: whole.part, text: fileName(filePath) };
  }

  const linked = PARTS.find(({ marker }) => qualifiedName.endsWith(`.${marker}`));

  return linked === undefined
    ? { text: qualifiedName }
    : { part: linked.part, text: qualifiedName.slice(0, -`.${linked.marker}`.length) };
}
