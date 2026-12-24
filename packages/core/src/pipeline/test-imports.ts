import type { ts } from 'ts-morph';
import type { SymbolId } from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import type { TargetSide } from './edge-targets.js';
import { isScriptFile } from './file-rules.js';
import { ALL_EXPORTS, declaredImports, loadsIn, type ImportRequest } from './import-requests.js';
import { ImportedCode, readOwn } from './imported-code.js';
import { isWithoutCode } from './without-code.js';

interface FoundImports {
  symbols: SymbolId[];
  /** As written. */
  unresolved: string[];
}

/** By an import declaration with names; each list sorted by code point, without duplicates. */
export interface TestImports extends FoundImports {
  /**
   * Everything the file reaches: also by running or loading a file, or
   * through a test file or one outside the program. `unresolved` has each
   * import and call that could bring in more than is known. In no order,
   * and with duplicates.
   */
  reached: FoundImports;
}

interface ImportContext {
  side: TargetSide;
  file: ts.SourceFile;
  repoId: string;
}

function declaredModules(side: TargetSide): Set<string> {
  return new Set(side.checker.getAmbientModules().map((symbol) => symbol.name.slice(1, -1)));
}

function importedByName({ side, file, repoId }: ImportContext): FoundImports {
  const code = new ImportedCode({ side, repoId, isThorough: false });
  const declared = declaredModules(side);
  const unresolved: string[] = [];

  for (const { specifier, names } of declaredImports(file)) {
    const resolved = side.loaded.resolveModule(file, specifier);

    if (resolved === undefined) {
      unresolved.push(...(declared.has(specifier) ? [] : [specifier]));
    } else {
      for (const name of names) {
        code.add(resolved, name);
      }
    }
  }

  return { symbols: code.symbols, unresolved: [...new Set(unresolved)].sort(compareCodePoints) };
}

function reachedCode({ side, file, repoId }: ImportContext): FoundImports {
  const { run, whole, computed } = loadsIn(file);
  const loaded = [...new Set([...whole, ...run])];
  let symbols: SymbolId[] = [];
  const unresolved = [...computed];

  const follow = ({ specifier, names }: ImportRequest): void => {
    const resolved = side.loaded.resolveModule(file, specifier);
    const code = new ImportedCode({ side, repoId, isThorough: true });

    if (resolved === undefined) {
      unresolved.push(...(isWithoutCode(side, file, specifier) ? [] : [specifier]));

      return;
    }

    for (const name of names) {
      code.add(resolved, name);
    }

    symbols = symbols.concat(code.symbols);
    unresolved.push(...(code.isLost ? [specifier] : []));
  };

  declaredImports(file).forEach(follow);

  for (const specifier of loaded) {
    follow({ specifier, names: [ALL_EXPORTS] });
  }

  return { symbols, unresolved };
}

export function importedSymbols(side: TargetSide, path: string, repoId: string): TestImports {
  const file = isScriptFile(path)
    ? (side.sourceFile(path) ?? readOwn(side, `${side.loaded.root}/${path}`))
    : undefined;

  if (file === undefined) {
    return { symbols: [], unresolved: [], reached: { symbols: [], unresolved: [] } };
  }

  const context = { side, file, repoId };

  return { ...importedByName(context), reached: reachedCode(context) };
}
