import { ts } from 'ts-morph';
import { SymbolKind, symbolIdToKey, type ChangeKind, type SymbolId } from '../types/index.js';
import { typeTarget, type TargetSide } from './edge-targets.js';
import { printSyntax } from './signature-text.js';
import type { SymbolEntry } from './symbol-index.js';

export interface ChangeTypeInfo {
  symbol: SymbolId;
  change: ChangeKind;
  /** As in the change: present only when its file was renamed. */
  oldFilePath?: string;
  /** Parameter type annotations as written, in order; `this` and unannotated parameters skipped. */
  inputTypes: string[];
  /** The return annotation, or a property's or variable's type annotation. */
  outputTypes: string[];
  /** True when a type named in those annotations, at any depth, is itself a changed symbol. */
  hasChangedTypes: boolean;
}

export interface ChangedSymbols {
  keys: ReadonlySet<string>;
  repoId: string;
}

interface TypeAnnotations {
  inputs: ts.TypeNode[];
  outputs: ts.TypeNode[];
}

type Callable = ts.FunctionDeclaration | ts.MethodDeclaration | ts.ConstructorDeclaration;

function isCallable(node: ts.Node): node is Callable {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node)
  );
}

function isOverloadSignature(node: ts.Node): boolean {
  return isCallable(node) && node.body === undefined;
}

function withoutImplementation(declarations: readonly ts.Node[]): ts.Node[] {
  const overloads = declarations.filter(isOverloadSignature);

  return overloads.length > 0 && overloads.length < declarations.length
    ? overloads
    : [...declarations];
}

function signaturesOf(entry: SymbolEntry): ts.Node[] {
  const declarations = entry.declarations.filter((declaration) => !ts.isSourceFile(declaration));

  if (entry.kind === SymbolKind.module) {
    return [];
  }

  if (entry.kind !== SymbolKind.class) {
    return withoutImplementation(declarations);
  }

  return withoutImplementation(
    declarations.flatMap((declaration) =>
      ts.isClassDeclaration(declaration)
        ? declaration.members.filter(ts.isConstructorDeclaration)
        : [],
    ),
  );
}

function isThisParameter(parameter: ts.ParameterDeclaration): boolean {
  return ts.isIdentifier(parameter.name) && parameter.name.text === 'this';
}

function functionAnnotations(node: ts.SignatureDeclaration): TypeAnnotations {
  return {
    inputs: node.parameters.flatMap((parameter) =>
      parameter.type === undefined || isThisParameter(parameter) ? [] : [parameter.type],
    ),
    outputs: node.type === undefined ? [] : [node.type],
  };
}

function initializerAnnotations(initializer: ts.Expression | undefined): TypeAnnotations {
  return initializer !== undefined &&
    (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer))
    ? functionAnnotations(initializer)
    : { inputs: [], outputs: [] };
}

function annotationsOf(node: ts.Node): TypeAnnotations {
  if (ts.isFunctionLike(node)) {
    return functionAnnotations(node);
  }

  if (ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node)) {
    const fromInitializer = initializerAnnotations(node.initializer);
    const own = node.type === undefined ? [] : [node.type];

    return { inputs: fromInitializer.inputs, outputs: [...own, ...fromInitializer.outputs] };
  }

  return ts.isExportAssignment(node)
    ? initializerAnnotations(node.expression)
    : { inputs: [], outputs: [] };
}

function typeText(node: ts.TypeNode): string {
  return printSyntax(node).replace(/\s+/g, ' ');
}

function printedOnce(nodes: readonly ts.TypeNode[]): string[] {
  const printed = nodes.map(typeText);

  return printed.filter((text, index) => printed.indexOf(text) === index);
}

function hasChangedReference(node: ts.Node, side: TargetSide, changed: ChangedSymbols): boolean {
  if (ts.isTypeReferenceNode(node)) {
    const target = typeTarget(side, node.typeName, changed.repoId);

    if ('to' in target && changed.keys.has(symbolIdToKey(target.to))) {
      return true;
    }
  }

  return ts.forEachChild(node, (child) => hasChangedReference(child, side, changed)) === true;
}

export function typeInfoOf(
  entry: SymbolEntry,
  side: TargetSide,
  changed: ChangedSymbols,
): Pick<ChangeTypeInfo, 'inputTypes' | 'outputTypes' | 'hasChangedTypes'> {
  const signatures = signaturesOf(entry);
  const parts = signatures.map(annotationsOf);
  const inputs = parts.flatMap((part) => part.inputs);
  const outputs = parts.flatMap((part) => part.outputs);
  const print = (nodes: readonly ts.TypeNode[]): string[] =>
    signatures.length <= 1 ? nodes.map(typeText) : printedOnce(nodes);

  return {
    inputTypes: print(inputs),
    outputTypes: print(outputs),
    hasChangedTypes: [...inputs, ...outputs].some((node) =>
      hasChangedReference(node, side, changed),
    ),
  };
}
