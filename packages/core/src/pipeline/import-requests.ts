import { ts } from 'ts-morph';
import { calleeHint, flatText } from './edge-hints.js';

export const ALL_EXPORTS = { all: true } as const;

export type Imported = string | typeof ALL_EXPORTS;

export interface ImportRequest {
  specifier: string;
  names: Imported[];
}

export const DEFAULT_EXPORT = 'default';

export const EXPORT_EQUALS = 'export=';

const LOADER_METHODS: ReadonlySet<string> = new Set(['requireActual', 'importActual']);

interface Binding {
  local: string;
  imported: Imported;
}

function clauseBindings({ name, namedBindings }: ts.ImportClause): Binding[] {
  const bindings: Binding[] =
    name === undefined ? [] : [{ local: name.text, imported: DEFAULT_EXPORT }];

  if (namedBindings === undefined) {
    return bindings;
  }

  if (ts.isNamespaceImport(namedBindings)) {
    return [...bindings, { local: namedBindings.name.text, imported: ALL_EXPORTS }];
  }

  return [
    ...bindings,
    ...namedBindings.elements.map((element) => ({
      local: element.name.text,
      imported: (element.propertyName ?? element.name).text,
    })),
  ];
}

export interface ImportedNames {
  specifier: string;
  bindings: Binding[];
}

/** What an import declaration with names, or an `import x = require()`, brings in. */
export function importedNames(statement: ts.Statement): ImportedNames | undefined {
  if (
    ts.isImportDeclaration(statement) &&
    statement.importClause !== undefined &&
    ts.isStringLiteralLike(statement.moduleSpecifier)
  ) {
    return {
      specifier: statement.moduleSpecifier.text,
      bindings: clauseBindings(statement.importClause),
    };
  }

  if (
    ts.isImportEqualsDeclaration(statement) &&
    ts.isExternalModuleReference(statement.moduleReference) &&
    ts.isStringLiteralLike(statement.moduleReference.expression)
  ) {
    return {
      specifier: statement.moduleReference.expression.text,
      bindings: [{ local: statement.name.text, imported: EXPORT_EQUALS }],
    };
  }

  return undefined;
}

export function declaredImports(file: ts.SourceFile): ImportRequest[] {
  return file.statements.flatMap((statement) => {
    const found = importedNames(statement);

    return found === undefined
      ? []
      : [{ specifier: found.specifier, names: found.bindings.map(({ imported }) => imported) }];
  });
}

function specifierWithoutNames(statement: ts.Statement): string | undefined {
  return ts.isImportDeclaration(statement) &&
    statement.importClause === undefined &&
    ts.isStringLiteralLike(statement.moduleSpecifier)
    ? statement.moduleSpecifier.text
    : undefined;
}

function isLoader(callee: ts.Expression): boolean {
  if (ts.isPropertyAccessExpression(callee)) {
    return LOADER_METHODS.has(callee.name.text);
  }

  return (
    callee.kind === ts.SyntaxKind.ImportKeyword ||
    (ts.isIdentifier(callee) && callee.text === 'require')
  );
}

function loadedPath(node: ts.Node): ts.Node | undefined {
  if (ts.isCallExpression(node)) {
    return isLoader(node.expression) ? node.arguments[0] : undefined;
  }

  if (ts.isImportTypeNode(node)) {
    return ts.isLiteralTypeNode(node.argument) ? node.argument.literal : undefined;
  }

  return ts.isExportDeclaration(node) ? node.moduleSpecifier : undefined;
}

/** The files that a file reaches in another way than an import with names. */
export interface Loads {
  /** `import './file'`. */
  run: string[];
  /** By a call, an import type or an `export … from`. */
  whole: string[];
  /** The calls whose path is worked out while running, as written. */
  computed: string[];
}

export function loadsIn(file: ts.SourceFile): Loads {
  const loads: Loads = {
    run: file.statements.flatMap((statement) => specifierWithoutNames(statement) ?? []),
    whole: [],
    computed: [],
  };

  const visit = (node: ts.Node): void => {
    const path = loadedPath(node);

    if (path !== undefined && ts.isStringLiteralLike(path)) {
      loads.whole.push(path.text);
    } else if (path !== undefined && ts.isCallExpression(node)) {
      loads.computed.push(`${calleeHint(node.expression)}(${flatText(path)})`);
    }

    ts.forEachChild(node, visit);
  };

  visit(file);

  return loads;
}
