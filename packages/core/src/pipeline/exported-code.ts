import { ts } from 'ts-morph';
import { isAlias, type TargetSide } from './edge-targets.js';
import { ALL_EXPORTS, DEFAULT_EXPORT, EXPORT_EQUALS, type Imported } from './import-requests.js';
import { valueIn } from './value-in.js';

const SCRIPT_WITHOUT_TYPES = /\.[cm]?jsx?$/;

interface BoundCommonJsFile extends ts.SourceFile {
  symbol?: ts.Symbol;
}

function standsForAll(file: ts.SourceFile, name: Imported): boolean {
  return (
    name === ALL_EXPORTS ||
    name === EXPORT_EQUALS ||
    (name === DEFAULT_EXPORT && SCRIPT_WITHOUT_TYPES.test(file.fileName))
  );
}

export function exportsNamed(side: TargetSide, file: ts.SourceFile, name: Imported): ts.Symbol[] {
  const { checker } = side;
  const moduleSymbol = checker.getSymbolAtLocation(file) ?? (file as BoundCommonJsFile).symbol;

  if (moduleSymbol === undefined) {
    return [];
  }

  const exports = checker.getExportsOfModule(moduleSymbol);
  const oneValue = moduleSymbol.exports?.get(ts.escapeLeadingUnderscores(EXPORT_EQUALS));
  const found = exports.filter((symbol) => symbol.name === name);

  if (found.length > 0) {
    return found;
  }

  if (!standsForAll(file, name)) {
    return oneValue === undefined ? [] : [oneValue];
  }

  return oneValue === undefined ? exports : [...(moduleSymbol.exports?.values() ?? [])];
}

function valueOf(declaration: ts.Declaration): ts.Expression | undefined {
  if (ts.isExportAssignment(declaration)) {
    return declaration.expression;
  }

  if (ts.isVariableDeclaration(declaration) || ts.isPropertyAssignment(declaration)) {
    return declaration.initializer;
  }

  const assigned = ts.isBinaryExpression(declaration) ? declaration : declaration.parent;

  return ts.isBinaryExpression(assigned) ? assigned.right : undefined;
}

function hasOwnCode(declaration: ts.Declaration): boolean {
  const value = valueOf(declaration);

  return value !== undefined && !ts.isIdentifier(value) && !ts.isVariableDeclaration(declaration);
}

export interface NamedCode {
  /** Where the code is, by the way to it as well as at its end. */
  declarations: ts.Declaration[];
  /** The last name on the way when that leads nowhere. */
  brokenAt?: ts.Declaration;
}

export function codeNamed({ checker }: TargetSide, symbol: ts.Symbol): NamedCode {
  const hops = new Set<ts.Symbol>();

  for (
    let hop: ts.Symbol | undefined = symbol;
    hop !== undefined && isAlias(hop) && !hops.has(hop);
    hop = checker.getImmediateAliasedSymbol(hop)
  ) {
    hops.add(hop);
  }

  const last = [...hops].at(-1);
  const end = last === undefined ? symbol : checker.getAliasedSymbol(symbol);
  const onTheWay = [...hops].flatMap(({ declarations = [] }) => declarations).filter(hasOwnCode);
  const declarations = [...onTheWay, ...(end.declarations ?? [])];
  const brokenAt = declarations.length === 0 ? last?.declarations?.[0] : undefined;

  return { declarations, ...(brokenAt === undefined ? {} : { brokenAt }) };
}

/** What an exported value only names: code of this file, or a file that it loads. */
export interface HeldCode {
  symbols: ts.Symbol[];
  specifiers: string[];
}

function loadedSpecifier(value: ts.Node): string | undefined {
  const [path] = ts.isCallExpression(value) ? value.arguments : [];

  return ts.isCallExpression(value) &&
    ts.isIdentifier(value.expression) &&
    value.expression.text === 'require' &&
    path !== undefined &&
    ts.isStringLiteralLike(path)
    ? path.text
    : undefined;
}

/** Another name for code, `require('./cart')`, or an object of them: `{ total, Cart: require('./cart') }`. */
export function heldCode({ checker }: TargetSide, declaration: ts.Declaration): HeldCode {
  const held: HeldCode = { symbols: [], specifiers: [] };

  const addSymbol = (symbol: ts.Symbol | undefined): void => {
    held.symbols.push(...(symbol === undefined ? [] : [symbol]));
  };

  const visitProperty = (property: ts.Declaration): void => {
    if (ts.isShorthandPropertyAssignment(property)) {
      addSymbol(checker.getShorthandAssignmentValueSymbol(property));
    } else if (ts.isSpreadAssignment(property)) {
      visit(property.expression);
    } else {
      visit(valueOf(property));
    }
  };

  const visit = (expression: ts.Expression | undefined): void => {
    const value = expression === undefined ? undefined : valueIn(expression);
    const specifier = value === undefined ? undefined : loadedSpecifier(value);

    if (specifier !== undefined) {
      held.specifiers.push(specifier);
    } else if (value !== undefined && ts.isObjectLiteralExpression(value)) {
      value.properties.forEach(visitProperty);
    } else if (value !== undefined && ts.isIdentifier(value)) {
      addSymbol(checker.getSymbolAtLocation(value));
    }
  };

  visitProperty(declaration);

  return held;
}
