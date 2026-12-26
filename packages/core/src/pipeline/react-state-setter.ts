import { ts } from 'ts-morph';
import { valueIn } from './value-in.js';

export interface NameLookUp {
  checker: ts.TypeChecker;
  symbolOf: (name: ts.Node) => ts.Symbol | undefined;
  moduleSpecifierOf: (imported: ts.Node) => ts.Expression | undefined;
}

const USE_STATE = 'useState';
const PACKAGES = '/node_modules/';
const REACT_FOLDERS = [`${PACKAGES}react/`, `${PACKAGES}@types/react/`];

function isInReact(declaration: ts.Node): boolean {
  const fileName = declaration.getSourceFile().fileName.toLowerCase();
  const start = fileName.lastIndexOf(PACKAGES);

  return start !== -1 && REACT_FOLDERS.some((folder) => fileName.startsWith(folder, start));
}

function isUseStateOfReact(symbol: ts.Symbol | undefined): boolean {
  const declarations = symbol?.declarations ?? [];

  return symbol?.name === USE_STATE && declarations.length > 0 && declarations.every(isInReact);
}

function isWholeModule(imported: ts.Node): boolean {
  return (
    ts.isImportClause(imported) ||
    ts.isNamespaceImport(imported) ||
    ts.isImportEqualsDeclaration(imported)
  );
}

function isImportedFromReact(
  name: ts.Identifier,
  isImport: (declaration: ts.Node) => boolean,
  { checker, moduleSpecifierOf }: NameLookUp,
): boolean {
  const [declaration, ...others] = checker.getSymbolAtLocation(name)?.declarations ?? [];
  const isOnlyImport = declaration !== undefined && others.length === 0 && isImport(declaration);
  const specifier = isOnlyImport ? moduleSpecifierOf(declaration) : undefined;
  const source = specifier === undefined ? undefined : checker.getSymbolAtLocation(specifier);

  return (source?.declarations ?? []).some((part) => ts.isSourceFile(part) && isInReact(part));
}

function namesUseState(callee: ts.Node, lookUp: NameLookUp): boolean {
  if (ts.isIdentifier(callee)) {
    return (
      isImportedFromReact(callee, ts.isImportSpecifier, lookUp) &&
      isUseStateOfReact(lookUp.symbolOf(callee))
    );
  }

  if (!ts.isPropertyAccessExpression(callee) && !ts.isElementAccessExpression(callee)) {
    return false;
  }

  const receiver = valueIn(callee.expression);
  const member = ts.isPropertyAccessExpression(callee) ? callee.name : callee.argumentExpression;

  return (
    ts.isIdentifier(receiver) &&
    isImportedFromReact(receiver, isWholeModule, lookUp) &&
    isUseStateOfReact(lookUp.symbolOf(member))
  );
}

function variableOfPairWith(setter: ts.Declaration): ts.VariableDeclaration | undefined {
  if (!ts.isBindingElement(setter) || !ts.isArrayBindingPattern(setter.parent)) {
    return undefined;
  }

  const { parent: pattern, dotDotDotToken, initializer } = setter;
  const isPlain = dotDotDotToken === undefined && initializer === undefined;

  return pattern.elements[1] === setter && isPlain && ts.isVariableDeclaration(pattern.parent)
    ? pattern.parent
    : undefined;
}

function isConst(variable: ts.VariableDeclaration): boolean {
  return (ts.getCombinedNodeFlags(variable) & ts.NodeFlags.Const) !== 0;
}

export function isReactStateSetter(declaration: ts.Declaration, lookUp: NameLookUp): boolean {
  const variable = variableOfPairWith(declaration);

  if (variable?.initializer === undefined || !isConst(variable)) {
    return false;
  }

  const value = valueIn(variable.initializer);

  return ts.isCallExpression(value) && namesUseState(valueIn(value.expression), lookUp);
}
