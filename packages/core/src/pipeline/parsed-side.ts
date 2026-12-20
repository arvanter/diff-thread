import type { ts } from 'ts-morph';
import type { LoadedSide } from './load-projects.js';
import { fileTokens, ownTokens, type Token } from './own-tokens.js';
import { signatureText } from './signature-text.js';
import { indexSymbols, projectSourceFile, type SymbolEntry } from './symbol-index.js';

export interface ParsedSide {
  file: ts.SourceFile | undefined;
  entries: SymbolEntry[];
  entry: (qualifiedName: string) => SymbolEntry | undefined;
  tokens: () => readonly Token[];
  ownTokensKey: (qualifiedName: string) => string;
}

export function parsedSide(side: LoadedSide, path: string, present: boolean): ParsedSide {
  const file = present ? projectSourceFile(side, path) : undefined;
  const entries = file === undefined ? [] : indexSymbols(file);
  const byName = new Map(entries.map((entry) => [entry.qualifiedName, entry]));
  const ownTokensByName = new Map<string, string>();
  let fileTokensOnce: Token[] | undefined;

  const tokens = (): readonly Token[] => {
    fileTokensOnce ??= file === undefined ? [] : fileTokens(file);

    return fileTokensOnce;
  };

  return {
    file,
    entries,
    entry: (qualifiedName) => byName.get(qualifiedName),
    tokens,
    ownTokensKey: (qualifiedName) => {
      const cached = ownTokensByName.get(qualifiedName);

      if (cached !== undefined) {
        return cached;
      }

      const entry = byName.get(qualifiedName);
      const key = JSON.stringify(entry === undefined ? null : ownTokens(tokens(), entry, entries));

      ownTokensByName.set(qualifiedName, key);

      return key;
    },
  };
}

export function hasSameSignature(
  base: SymbolEntry | undefined,
  head: SymbolEntry | undefined,
): boolean {
  return base !== undefined && head !== undefined && signatureText(base) === signatureText(head);
}
