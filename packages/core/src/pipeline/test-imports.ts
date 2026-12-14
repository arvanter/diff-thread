import { ts } from 'ts-morph';
import { symbolIdToKey, type SymbolId } from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import type { TargetSide } from './edge-targets.js';
import { isScriptFile } from './file-rules.js';

const ALL_EXPORTS = { all: true } as const;

type Imported = string | typeof ALL_EXPORTS;

interface ImportRequest {
  specifier: string;
  names: Imported[];
}

const DEFAULT_EXPORT = 'default';

const EXPORT_EQUALS = 'export=';

function readOwn(side: TargetSide, path: string): ts.SourceFile | undefined {
  const fileName = `${side.loaded.root}/${path}`;
  const fileSystem = side.loaded.project.getFileSystem();

  if (!fileSystem.fileExistsSync(fileName)) {
    return undefined;
  }

  return ts.createSourceFile(
    fileName,
    fileSystem.readFileSync(fileName),
    ts.ScriptTarget.Latest,
    true,
  );
}

function importClauseNames(clause: ts.ImportClause): Imported[] {
  const names: Imported[] = clause.name === undefined ? [] : [DEFAULT_EXPORT];
  const bindings = clause.namedBindings;

  if (bindings === undefined) {
    return names;
  }

  if (ts.isNamespaceImport(bindings)) {
    return [...names, ALL_EXPORTS];
  }

  return [
    ...names,
    ...bindings.elements.map((element) => (element.propertyName ?? element.name).text),
  ];
}

function requestOf(statement: ts.Statement): ImportRequest | undefined {
  if (
    ts.isImportDeclaration(statement) &&
    statement.importClause !== undefined &&
    ts.isStringLiteralLike(statement.moduleSpecifier)
  ) {
    return {
      specifier: statement.moduleSpecifier.text,
      names: importClauseNames(statement.importClause),
    };
  }

  if (
    ts.isImportEqualsDeclaration(statement) &&
    ts.isExternalModuleReference(statement.moduleReference) &&
    ts.isStringLiteralLike(statement.moduleReference.expression)
  ) {
    return { specifier: statement.moduleReference.expression.text, names: [EXPORT_EQUALS] };
  }

  return undefined;
}

function moduleExports(side: TargetSide, target: ts.SourceFile): ts.Symbol[] {
  const moduleSymbol = side.checker.getSymbolAtLocation(target);

  return moduleSymbol === undefined ? [] : side.checker.getExportsOfModule(moduleSymbol);
}

function exportsNamed(side: TargetSide, target: ts.SourceFile, name: Imported): ts.Symbol[] {
  const exports = moduleExports(side, target);

  if (name === ALL_EXPORTS) {
    return exports;
  }

  if (name !== EXPORT_EQUALS) {
    return exports.filter((symbol) => symbol.name === name);
  }

  const exportEquals = side.checker
    .getSymbolAtLocation(target)
    ?.exports?.get(ts.escapeLeadingUnderscores(EXPORT_EQUALS));

  return exportEquals === undefined ? exports : [exportEquals];
}

function declarationsOf(side: TargetSide, symbol: ts.Symbol): readonly ts.Declaration[] {
  const aliased =
    (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? side.checker.getAliasedSymbol(symbol) : symbol;

  return aliased.declarations ?? [];
}

interface ImportContext {
  side: TargetSide;
  file: ts.SourceFile;
  repoId: string;
}

function symbolsOf(context: ImportContext, request: ImportRequest, resolved: string): SymbolId[] {
  const { side, repoId } = context;
  const target = side.program.getSourceFile(resolved);

  if (target === undefined || side.isExternal(target)) {
    return [];
  }

  return request.names
    .flatMap((name) => exportsNamed(side, target, name))
    .flatMap((symbol) => declarationsOf(side, symbol))
    .filter((declaration) => !side.isExternal(declaration.getSourceFile()))
    .flatMap((declaration) => side.enclosing(declaration, repoId)?.symbol ?? []);
}

export interface TestImports {
  /** Sorted by symbol key. */
  symbols: SymbolId[];
  /** Specifiers that did not resolve, sorted by code point. */
  unresolved: string[];
}

function declaredModules(side: TargetSide): Set<string> {
  return new Set(side.checker.getAmbientModules().map((symbol) => symbol.name.slice(1, -1)));
}

function sortedByKey(symbols: readonly SymbolId[]): SymbolId[] {
  const found = new Map(symbols.map((symbol) => [symbolIdToKey(symbol), symbol] as const));

  return [...found.entries()]
    .sort(([left], [right]) => compareCodePoints(left, right))
    .map(([, symbol]) => symbol);
}

export function importedSymbols(side: TargetSide, path: string, repoId: string): TestImports {
  const file = isScriptFile(path) ? (side.sourceFile(path) ?? readOwn(side, path)) : undefined;

  if (file === undefined) {
    return { symbols: [], unresolved: [] };
  }

  const context = { side, file, repoId };
  const symbols: SymbolId[] = [];
  const unresolved = new Set<string>();
  const declared = declaredModules(side);

  for (const request of file.statements.flatMap((statement) => requestOf(statement) ?? [])) {
    const resolved = side.loaded.resolveModule(file, request.specifier);

    if (resolved === undefined) {
      if (!declared.has(request.specifier)) {
        unresolved.add(request.specifier);
      }
    } else {
      symbols.push(...symbolsOf(context, request, resolved));
    }
  }

  return { symbols: sortedByKey(symbols), unresolved: [...unresolved].sort(compareCodePoints) };
}
