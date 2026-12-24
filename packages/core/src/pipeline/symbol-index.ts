import { ts } from 'ts-morph';
import { SymbolKind } from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import { isSharedLine, lineCount, lineRange } from './line-span.js';
import { isScriptFile } from './file-rules.js';
import type { LoadedSide } from './load-projects.js';

export const MODULE_SYMBOL = '<module>';

export interface Span {
  start: number;
  end: number;
}

export function compareSpans(left: Span, right: Span): number {
  return left.start - right.start || left.end - right.end;
}

export interface SymbolEntry {
  qualifiedName: string;
  kind: SymbolKind;
  spans: Span[];
  declarations: ts.Node[];
  /** Lines `<module>` owns because they are shared by several declarations; empty for other symbols. */
  sharedLines: Span[];
}

interface SymbolName {
  qualifiedName: string;
  kind: SymbolKind;
}

interface Scope {
  prefix: string;
  topLevel: boolean;
}

type StatementHandler = (node: ts.Statement, scope: Scope, index: IndexBuilder) => void;

export function firstDeclaration(entry: SymbolEntry): ts.Node | undefined {
  let first: ts.Node | undefined;

  for (const declaration of entry.declarations) {
    if (!ts.isSourceFile(declaration) && (first === undefined || declaration.pos < first.pos)) {
      first = declaration;
    }
  }

  return first;
}

function textOf(node: ts.Node): string {
  return node.getText().replace(/\r\n?/g, '\n');
}

class IndexBuilder {
  private readonly entries = new Map<string, SymbolEntry>();

  constructor(readonly sourceFile: ts.SourceFile) {}

  add(symbol: SymbolName, declaration: ts.Node, span: Span = this.spanOf(declaration)): void {
    const entry = this.entryFor(symbol);

    entry.spans.push(span);
    entry.declarations.push(declaration);
  }

  loose(node: ts.Node, scope: Scope): void {
    if (scope.topLevel) {
      this.add({ qualifiedName: MODULE_SYMBOL, kind: SymbolKind.module }, node);
    }
  }

  spanOf(node: ts.Node): Span {
    return this.withLineComments(node.pos, {
      start: node.getStart(this.sourceFile, true),
      end: node.end,
    });
  }

  withLineComments(fullStart: number, span: Span): Span {
    const text = this.sourceFile.text;

    return {
      start: leadingCommentStart(text, fullStart, span.start),
      end: trailingCommentEnd(text, span.end),
    };
  }

  addSharedLines(): void {
    const entries = [...this.entries.values()];
    const lines = lineCount(this.sourceFile);

    for (let line = 1; line <= lines; line += 1) {
      const range = lineRange(this.sourceFile, line);

      if (range !== undefined && isSharedLine(entries, range)) {
        const symbol = { qualifiedName: MODULE_SYMBOL, kind: SymbolKind.module };

        this.add(symbol, this.sourceFile, range);
        this.entryFor(symbol).sharedLines.push(range);
      }
    }
  }

  sorted(): SymbolEntry[] {
    const entries = [...this.entries.values()];

    for (const entry of entries) {
      entry.spans.sort((left, right) => left.start - right.start || right.end - left.end);
    }

    return entries.sort(compareEntries);
  }

  private entryFor({ qualifiedName, kind }: SymbolName): SymbolEntry {
    const existing = this.entries.get(qualifiedName);

    if (existing !== undefined) {
      return existing;
    }

    const created: SymbolEntry = {
      qualifiedName,
      kind,
      spans: [],
      declarations: [],
      sharedLines: [],
    };

    this.entries.set(qualifiedName, created);

    return created;
  }
}

function isBlank(text: string): boolean {
  return !/\S/.test(text);
}

function leadingCommentStart(text: string, fullStart: number, start: number): number {
  const ranges = ts.getLeadingCommentRanges(text, fullStart) ?? [];
  let extended = start;

  for (const range of [...ranges].reverse()) {
    if (range.end > extended) {
      continue;
    }

    if (text.slice(range.end, extended).includes('\n')) {
      break;
    }

    extended = range.pos;
  }

  const lineStart = text.lastIndexOf('\n', extended - 1) + 1;

  return isBlank(text.slice(lineStart, extended)) ? extended : start;
}

function trailingCommentEnd(text: string, end: number): number {
  const last = (ts.getTrailingCommentRanges(text, end) ?? []).at(-1);

  if (last === undefined) {
    return end;
  }

  const lineEnd = text.indexOf('\n', last.end);

  return isBlank(text.slice(last.end, lineEnd < 0 ? text.length : lineEnd)) ? last.end : end;
}

function firstSpan(entry: SymbolEntry): Span {
  return entry.spans[0] ?? { start: 0, end: 0 };
}

function compareEntries(left: SymbolEntry, right: SymbolEntry): number {
  const leftSpan = firstSpan(left);
  const rightSpan = firstSpan(right);

  return (
    leftSpan.start - rightSpan.start ||
    rightSpan.end - leftSpan.end ||
    compareCodePoints(left.qualifiedName, right.qualifiedName)
  );
}

function isDefaultExport(node: ts.FunctionDeclaration | ts.ClassDeclaration): boolean {
  return (ts.getModifiers(node) ?? []).some(
    (modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword,
  );
}

export function declarationName(
  node: ts.FunctionDeclaration | ts.ClassDeclaration,
): string | undefined {
  if (node.name !== undefined) {
    return node.name.text;
  }

  return isDefaultExport(node) ? 'default' : undefined;
}

function memberName(member: ts.ClassElement): string | undefined {
  if (ts.isConstructorDeclaration(member)) {
    return 'constructor';
  }

  const { name } = member;

  if (name === undefined) {
    return undefined;
  }

  if (ts.isComputedPropertyName(name)) {
    return `[${textOf(name.expression)}]`;
  }

  return ts.isIdentifier(name) || ts.isPrivateIdentifier(name) ? name.text : textOf(name);
}

function memberKind(member: ts.ClassElement): SymbolKind | undefined {
  if (ts.isPropertyDeclaration(member)) {
    return SymbolKind.property;
  }

  const isCallable =
    ts.isMethodDeclaration(member) ||
    ts.isConstructorDeclaration(member) ||
    ts.isGetAccessorDeclaration(member) ||
    ts.isSetAccessorDeclaration(member);

  return isCallable ? SymbolKind.method : undefined;
}

function isStatic(member: ts.ClassElement): boolean {
  return (
    ts.canHaveModifiers(member) &&
    (ts.getModifiers(member) ?? []).some(
      (modifier) => modifier.kind === ts.SyntaxKind.StaticKeyword,
    )
  );
}

function visitClassMembers(
  node: ts.ClassDeclaration,
  className: string,
  index: IndexBuilder,
): void {
  for (const member of node.members) {
    const name = memberName(member);
    const kind = memberKind(member);

    if (name !== undefined && kind !== undefined) {
      const scope = isStatic(member) ? `${className}.static` : className;

      index.add({ qualifiedName: `${scope}.${name}`, kind }, member);
    }
  }
}

const visitFunction: StatementHandler = (node, scope, index) => {
  const name = declarationName(node as ts.FunctionDeclaration);

  if (name === undefined) {
    index.loose(node, scope);
  } else {
    index.add({ qualifiedName: scope.prefix + name, kind: SymbolKind.function }, node);
  }
};

const visitClass: StatementHandler = (node, scope, index) => {
  const declaration = node as ts.ClassDeclaration;
  const name = declarationName(declaration);

  if (name === undefined) {
    index.loose(node, scope);

    return;
  }

  index.add({ qualifiedName: scope.prefix + name, kind: SymbolKind.class }, node);
  visitClassMembers(declaration, scope.prefix + name, index);
};

function visitNamed(kind: SymbolKind): StatementHandler {
  return (node, scope, index) => {
    const { name } = node as ts.InterfaceDeclaration | ts.TypeAliasDeclaration | ts.EnumDeclaration;

    index.add({ qualifiedName: scope.prefix + name.text, kind }, node);
  };
}

function isFunctionInitializer(initializer: ts.Expression | undefined): boolean {
  return (
    initializer !== undefined &&
    (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer))
  );
}

function declaratorSpan(
  statement: ts.VariableStatement,
  position: number,
  index: IndexBuilder,
): Span {
  const declarations = statement.declarationList.declarations;
  const declarator = declarations[position];
  const whole = index.spanOf(statement);

  if (declarator === undefined || declarations.length === 1) {
    return whole;
  }

  const own = index.withLineComments(declarator.pos, {
    start: declarator.getStart(index.sourceFile),
    end: commaEnd(declarator, index.sourceFile),
  });

  return {
    start: position === 0 ? whole.start : own.start,
    end: position === declarations.length - 1 ? whole.end : own.end,
  };
}

function commaEnd(declarator: ts.VariableDeclaration, file: ts.SourceFile): number {
  const list = declarator.parent
    .getChildren(file)
    .find((child) => child.kind === ts.SyntaxKind.SyntaxList);
  const siblings = list?.getChildren(file) ?? [];
  const next = siblings[siblings.indexOf(declarator) + 1];

  return next?.kind === ts.SyntaxKind.CommaToken ? next.end : declarator.end;
}

const visitVariables: StatementHandler = (node, scope, index) => {
  const statement = node as ts.VariableStatement;
  const declarations = statement.declarationList.declarations;

  if (declarations.every((declarator) => !ts.isIdentifier(declarator.name))) {
    index.loose(statement, scope);

    return;
  }

  declarations.forEach((declarator, position) => {
    if (!ts.isIdentifier(declarator.name)) {
      index.loose(declarator, scope);

      return;
    }

    const kind = isFunctionInitializer(declarator.initializer)
      ? SymbolKind.function
      : SymbolKind.variable;

    index.add(
      { qualifiedName: scope.prefix + declarator.name.text, kind },
      declarator,
      declaratorSpan(statement, position, index),
    );
  });
};

const visitExportAssignment: StatementHandler = (node, scope, index) => {
  const assignment = node as ts.ExportAssignment;

  if (!ts.isIdentifier(assignment.expression)) {
    const name = assignment.isExportEquals === true ? 'export=' : 'default';
    const kind = isFunctionInitializer(assignment.expression)
      ? SymbolKind.function
      : SymbolKind.variable;

    index.add({ qualifiedName: `${scope.prefix}${name}`, kind }, node);
  }
};

export function namespaceName(node: ts.ModuleDeclaration): string {
  return ts.isIdentifier(node.name) ? node.name.text : textOf(node.name);
}

/** The qualified name of a namespace, with those it is written in. */
export function namespacePath(declaration: ts.ModuleDeclaration): string {
  const names: string[] = [];

  for (let node: ts.Node = declaration; !ts.isSourceFile(node); node = node.parent) {
    if (ts.isModuleDeclaration(node)) {
      names.unshift(namespaceName(node));
    }
  }

  return names.join('.');
}

function visitNamespaceBody(node: ts.ModuleDeclaration, prefix: string, index: IndexBuilder): void {
  const inner: Scope = { prefix: `${prefix}${namespaceName(node)}.`, topLevel: false };
  const { body } = node;

  if (body === undefined) {
    return;
  }

  if (ts.isModuleDeclaration(body)) {
    visitNamespaceBody(body, inner.prefix, index);
  } else if (ts.isModuleBlock(body)) {
    visitStatements(body.statements, inner, index);
  }
}

const visitNamespace: StatementHandler = (node, scope, index) => {
  index.loose(node, scope);
  visitNamespaceBody(node as ts.ModuleDeclaration, scope.prefix, index);
};

const ignoreWiring: StatementHandler = () => undefined;

const STATEMENT_HANDLERS: ReadonlyMap<ts.SyntaxKind, StatementHandler> = new Map([
  [ts.SyntaxKind.FunctionDeclaration, visitFunction],
  [ts.SyntaxKind.ClassDeclaration, visitClass],
  [ts.SyntaxKind.InterfaceDeclaration, visitNamed(SymbolKind.interface)],
  [ts.SyntaxKind.TypeAliasDeclaration, visitNamed(SymbolKind.typeAlias)],
  [ts.SyntaxKind.EnumDeclaration, visitNamed(SymbolKind.enum)],
  [ts.SyntaxKind.VariableStatement, visitVariables],
  [ts.SyntaxKind.ExportAssignment, visitExportAssignment],
  [ts.SyntaxKind.ModuleDeclaration, visitNamespace],
  [ts.SyntaxKind.ImportDeclaration, ignoreWiring],
  [ts.SyntaxKind.ImportEqualsDeclaration, ignoreWiring],
  [ts.SyntaxKind.ExportDeclaration, ignoreWiring],
]);

function visitStatements(
  statements: readonly ts.Statement[],
  scope: Scope,
  index: IndexBuilder,
): void {
  for (const statement of statements) {
    const handler = STATEMENT_HANDLERS.get(statement.kind);

    if (handler === undefined) {
      index.loose(statement, scope);
    } else {
      handler(statement, scope, index);
    }
  }
}

export function indexSymbols(sourceFile: ts.SourceFile): SymbolEntry[] {
  const index = new IndexBuilder(sourceFile);

  visitStatements(sourceFile.statements, { prefix: '', topLevel: true }, index);
  index.addSharedLines();

  return index.sorted();
}

export function projectSourceFile(side: LoadedSide, path: string): ts.SourceFile | undefined {
  return side.projectFiles.includes(path) ? scriptSourceFile(side, path) : undefined;
}

export function scriptSourceFile(side: LoadedSide, path: string): ts.SourceFile | undefined {
  if (!isScriptFile(path)) {
    return undefined;
  }

  return side.project.getSourceFile(`${side.root}/${path}`)?.compilerNode;
}
