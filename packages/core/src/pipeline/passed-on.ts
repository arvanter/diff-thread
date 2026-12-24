import { ts } from 'ts-morph';
import {
  ALL_EXPORTS,
  DEFAULT_EXPORT,
  EXPORT_EQUALS,
  importedNames,
  type Imported,
} from './import-requests.js';

interface Source {
  specifier: string;
  imported: Imported;
}

interface NamedSource extends Source {
  /** The name the file exports it under. */
  name: string;
}

/** What a file exports from other files. */
export interface PassedOn {
  named: NamedSource[];
  /** The files of each `export * from`. */
  whole: string[];
}

function importedSources(file: ts.SourceFile): ReadonlyMap<string, Source> {
  return new Map(
    file.statements.flatMap((statement) => {
      const found = importedNames(statement);

      return (found?.bindings ?? []).map(
        ({ local, imported }) => [local, { specifier: found?.specifier ?? '', imported }] as const,
      );
    }),
  );
}

function fromExportList(
  { exportClause, moduleSpecifier }: ts.ExportDeclaration,
  imported: ReadonlyMap<string, Source>,
): NamedSource[] {
  const specifier =
    moduleSpecifier !== undefined && ts.isStringLiteralLike(moduleSpecifier)
      ? moduleSpecifier.text
      : undefined;

  if (exportClause === undefined) {
    return [];
  }

  if (ts.isNamespaceExport(exportClause)) {
    return specifier === undefined
      ? []
      : [{ name: exportClause.name.text, specifier, imported: ALL_EXPORTS }];
  }

  return exportClause.elements.flatMap(({ name, propertyName }) => {
    const local = (propertyName ?? name).text;
    const source = specifier === undefined ? imported.get(local) : { specifier, imported: local };

    return source === undefined ? [] : [{ name: name.text, ...source }];
  });
}

function fromAssignment(
  { expression, isExportEquals }: ts.ExportAssignment,
  imported: ReadonlyMap<string, Source>,
): NamedSource[] {
  const source = ts.isIdentifier(expression) ? imported.get(expression.text) : undefined;
  const name = isExportEquals === true ? EXPORT_EQUALS : DEFAULT_EXPORT;

  return source === undefined ? [] : [{ name, ...source }];
}

export function passedOn(file: ts.SourceFile): PassedOn {
  const imported = importedSources(file);
  const found: PassedOn = { named: [], whole: [] };

  for (const statement of file.statements) {
    if (ts.isExportAssignment(statement)) {
      found.named.push(...fromAssignment(statement, imported));
    } else if (ts.isExportDeclaration(statement)) {
      const { exportClause, moduleSpecifier } = statement;

      found.named.push(...fromExportList(statement, imported));

      if (
        exportClause === undefined &&
        moduleSpecifier !== undefined &&
        ts.isStringLiteralLike(moduleSpecifier)
      ) {
        found.whole.push(moduleSpecifier.text);
      }
    }
  }

  return found;
}
