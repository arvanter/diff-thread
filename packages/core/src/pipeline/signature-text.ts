import { ts } from 'ts-morph';
import { SymbolKind } from '../types/index.js';
import type { SymbolEntry } from './symbol-index.js';

type Head = (node: ts.Node) => ts.Node | string;

const { factory } = ts;

interface SourcelessPrinter {
  printNode(hint: ts.EmitHint, node: ts.Node, sourceFile: ts.SourceFile | undefined): string;
}

const printer: SourcelessPrinter = ts.createPrinter({
  removeComments: true,
  newLine: ts.NewLineKind.LineFeed,
});

function emptyBody(): ts.Block {
  return factory.createBlock([]);
}

function functionHead(initializer: ts.Expression | undefined): ts.Expression | undefined {
  if (initializer !== undefined && ts.isArrowFunction(initializer)) {
    const arrow = initializer;

    return factory.updateArrowFunction(
      arrow,
      arrow.modifiers,
      arrow.typeParameters,
      arrow.parameters,
      arrow.type,
      arrow.equalsGreaterThanToken,
      emptyBody(),
    );
  }

  if (initializer !== undefined && ts.isFunctionExpression(initializer)) {
    const expression = initializer;

    return factory.updateFunctionExpression(
      expression,
      expression.modifiers,
      expression.asteriskToken,
      expression.name,
      expression.typeParameters,
      expression.parameters,
      expression.type,
      emptyBody(),
    );
  }

  return undefined;
}

const functionDeclaration: Head = (node) => {
  const declaration = node as ts.FunctionDeclaration;

  return factory.updateFunctionDeclaration(
    declaration,
    declaration.modifiers,
    declaration.asteriskToken,
    declaration.name,
    declaration.typeParameters,
    declaration.parameters,
    declaration.type,
    undefined,
  );
};

const method: Head = (node) => {
  const declaration = node as ts.MethodDeclaration;

  return factory.updateMethodDeclaration(
    declaration,
    declaration.modifiers,
    declaration.asteriskToken,
    declaration.name,
    declaration.questionToken,
    declaration.typeParameters,
    declaration.parameters,
    declaration.type,
    undefined,
  );
};

const constructorHead: Head = (node) => {
  const declaration = node as ts.ConstructorDeclaration;

  return factory.updateConstructorDeclaration(
    declaration,
    declaration.modifiers,
    declaration.parameters,
    undefined,
  );
};

const getAccessor: Head = (node) => {
  const declaration = node as ts.GetAccessorDeclaration;

  return factory.updateGetAccessorDeclaration(
    declaration,
    declaration.modifiers,
    declaration.name,
    declaration.parameters,
    declaration.type,
    undefined,
  );
};

const setAccessor: Head = (node) => {
  const declaration = node as ts.SetAccessorDeclaration;

  return factory.updateSetAccessorDeclaration(
    declaration,
    declaration.modifiers,
    declaration.name,
    declaration.parameters,
    undefined,
  );
};

const property: Head = (node) => {
  const declaration = node as ts.PropertyDeclaration;

  return factory.updatePropertyDeclaration(
    declaration,
    declaration.modifiers,
    declaration.name,
    declaration.questionToken ?? declaration.exclamationToken,
    declaration.type,
    functionHead(declaration.initializer),
  );
};

const variable: Head = (node) => {
  const declarator = node as ts.VariableDeclaration;
  const list = declarator.parent as ts.VariableDeclarationList;
  const statement = list.parent;
  const modifiers = ts.isVariableStatement(statement) ? statement.modifiers : undefined;
  const head = factory.updateVariableDeclaration(
    declarator,
    declarator.name,
    declarator.exclamationToken,
    declarator.type,
    functionHead(declarator.initializer),
  );

  return factory.createVariableStatement(
    modifiers,
    factory.createVariableDeclarationList([head], list.flags & ts.NodeFlags.BlockScoped),
  );
};

const classHead: Head = (node) => {
  const declaration = node as ts.ClassDeclaration;

  return factory.updateClassDeclaration(
    declaration,
    declaration.modifiers,
    declaration.name,
    declaration.typeParameters,
    declaration.heritageClauses,
    declaration.members.filter(ts.isIndexSignatureDeclaration),
  );
};

const exportDefault: Head = (node) => {
  const assignment = node as ts.ExportAssignment;
  const head = functionHead(assignment.expression);

  if (head !== undefined) {
    return factory.updateExportAssignment(assignment, assignment.modifiers, head);
  }

  return assignment.isExportEquals === true ? 'export =' : 'export default';
};

const whole: Head = (node) => node;

const HEADS: ReadonlyMap<ts.SyntaxKind, Head> = new Map([
  [ts.SyntaxKind.FunctionDeclaration, functionDeclaration],
  [ts.SyntaxKind.MethodDeclaration, method],
  [ts.SyntaxKind.Constructor, constructorHead],
  [ts.SyntaxKind.GetAccessor, getAccessor],
  [ts.SyntaxKind.SetAccessor, setAccessor],
  [ts.SyntaxKind.PropertyDeclaration, property],
  [ts.SyntaxKind.VariableDeclaration, variable],
  [ts.SyntaxKind.ClassDeclaration, classHead],
  [ts.SyntaxKind.ExportAssignment, exportDefault],
]);

function withoutTrailingComma<T extends ts.Node>(elements: ts.NodeArray<T>): ts.NodeArray<T> {
  return factory.createNodeArray([...elements], false);
}

function isUntypedIndexSignature(node: ts.Node): boolean {
  return (
    ts.isIndexSignatureDeclaration(node) && (node as { type?: ts.TypeNode }).type === undefined
  );
}

function alwaysMultiLine(node: ts.Node, context: ts.TransformationContext): ts.Node {
  if (isUntypedIndexSignature(node)) {
    return node;
  }

  const visited = ts.visitEachChild(node, (child) => alwaysMultiLine(child, context), context);

  if (ts.isObjectLiteralExpression(visited)) {
    return factory.createObjectLiteralExpression(withoutTrailingComma(visited.properties), true);
  }

  if (ts.isArrayLiteralExpression(visited)) {
    return factory.createArrayLiteralExpression(withoutTrailingComma(visited.elements), true);
  }

  if (ts.isObjectBindingPattern(visited)) {
    return factory.createObjectBindingPattern(withoutTrailingComma(visited.elements));
  }

  if (ts.isArrayBindingPattern(visited)) {
    return factory.createArrayBindingPattern(withoutTrailingComma(visited.elements));
  }

  return ts.isBlock(visited) ? factory.createBlock(visited.statements, true) : visited;
}

export function printSyntax(node: ts.Node): string {
  const result = ts.transform(node, [(context) => (root) => alwaysMultiLine(root, context)]);
  const [normalised] = result.transformed;
  const text =
    normalised === undefined
      ? ''
      : printer.printNode(ts.EmitHint.Unspecified, normalised, undefined);

  result.dispose();

  return text.replace(/\r\n?/g, '\n');
}

function declarationSignature(declaration: ts.Node): string {
  const head = (HEADS.get(declaration.kind) ?? whole)(declaration);

  return typeof head === 'string' ? head : printSyntax(head);
}

export function signatureText(entry: SymbolEntry): string {
  if (entry.kind === SymbolKind.module) {
    return '';
  }

  return entry.declarations.map(declarationSignature).join('\n');
}
