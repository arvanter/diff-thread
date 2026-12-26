import { isAbsolute, relative } from 'node:path';
import { ts } from 'ts-morph';
import { UnresolvedReason, symbolIdToKey, type SymbolId } from '../types/index.js';
import { compareCodePoints, slashed } from '../util/index.js';
import { isTestFile } from './file-rules.js';
import {
  basesOf,
  extendedBase,
  inheritedConstructors,
  ownConstructor,
  type Inherited,
} from './inherited-constructor.js';
import { hasInjectionToken, injectedToken } from './injection-token.js';
import type { LoadedSide } from './load-projects.js';
import { isReactStateSetter } from './react-state-setter.js';
import { StoredFiles } from './stored-files.js';
import { indexSymbols, MODULE_SYMBOL, type SymbolEntry } from './symbol-index.js';

export const NO_EDGE = { noEdge: true } as const;

export type Target = { to: SymbolId } | { reason: UnresolvedReason } | typeof NO_EDGE;

interface FileIndex {
  entries: SymbolEntry[];
  names: ReadonlyMap<ts.Node, string>;
}

const MAX_ALIAS_HOPS = 64;

function isInstalled(path: string): boolean {
  return path.split('/').includes('node_modules');
}

export class TargetSide {
  readonly program: ts.Program;
  readonly checker: ts.TypeChecker;
  readonly files: StoredFiles;
  private readonly indexes = new Map<ts.SourceFile, FileIndex>();
  private readonly located = new Map<string, SymbolEntry>();

  constructor(
    readonly loaded: LoadedSide,
    readonly headPathOf: (path: string) => string,
  ) {
    this.program = loaded.project.getProgram().compilerObject;
    this.checker = this.program.getTypeChecker();
    this.files = new StoredFiles(loaded);
  }

  sourceFile(path: string): ts.SourceFile | undefined {
    const file = this.program.getSourceFile(`${this.loaded.root}/${path}`);

    return file !== undefined && this.repoPath(file) === path ? file : undefined;
  }

  index(file: ts.SourceFile): FileIndex {
    const cached = this.indexes.get(file);

    if (cached !== undefined) {
      return cached;
    }

    const entries = indexSymbols(file);
    const names = new Map<ts.Node, string>();

    for (const entry of entries) {
      for (const declaration of entry.declarations) {
        if (!ts.isSourceFile(declaration)) {
          names.set(declaration, entry.qualifiedName);
        }
      }
    }

    const created = { entries, names };

    this.indexes.set(file, created);

    return created;
  }

  repoPath(file: ts.SourceFile): string | undefined {
    return this.repoPathOf(file.fileName);
  }

  isExternal(file: ts.SourceFile): boolean {
    return this.program.isSourceFileDefaultLibrary(file) || this.isExternalPath(file.fileName);
  }

  isExternalPath(fileName: string): boolean {
    const path = this.repoPathOf(fileName);

    return path === undefined || isInstalled(path) || isTestFile(this.headPathOf(path));
  }

  /** Whether a file is the repo's own, test files included, and not an installed one. */
  isRepoPath(fileName: string): boolean {
    const path = this.repoPathOf(fileName);

    return path !== undefined && !isInstalled(path);
  }

  private repoPathOf(fileName: string): string | undefined {
    const path = slashed(relative(this.loaded.root, fileName));

    return path.startsWith('../') || isAbsolute(path) ? undefined : path;
  }

  locate(declaration: ts.Node, repoId: string): Target {
    const found = this.enclosing(declaration, repoId);

    return found === undefined ? NO_EDGE : { to: found.symbol };
  }

  enclosing(node: ts.Node, repoId: string): Enclosing | undefined {
    const file = node.getSourceFile();
    const path = this.repoPath(file);

    if (path === undefined) {
      return undefined;
    }

    const { names, entries } = this.index(file);
    let qualifiedName = MODULE_SYMBOL;

    for (let current: ts.Node = node; !ts.isSourceFile(current); current = current.parent) {
      const name = names.get(current);

      if (name !== undefined) {
        qualifiedName = name;
        break;
      }
    }

    const symbol = { repoId, filePath: this.headPathOf(path), qualifiedName };
    const entry = entries.find((candidate) => candidate.qualifiedName === qualifiedName);

    if (entry !== undefined) {
      this.located.set(symbolIdToKey(symbol), entry);
    }

    return { symbol, entry };
  }

  entryOf(symbol: SymbolId): SymbolEntry | undefined {
    const recorded = this.located.get(symbolIdToKey(symbol));

    if (recorded !== undefined || this.headPathOf(symbol.filePath) !== symbol.filePath) {
      return recorded;
    }

    const file = this.sourceFile(symbol.filePath);

    return file === undefined
      ? undefined
      : this.index(file).entries.find((entry) => entry.qualifiedName === symbol.qualifiedName);
  }
}

export interface Enclosing {
  symbol: SymbolId;
  entry: SymbolEntry | undefined;
}

export function moduleSpecifierOf(declaration: ts.Node): ts.Expression | undefined {
  for (let node: ts.Node = declaration; !ts.isSourceFile(node); node = node.parent) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      return node.moduleSpecifier;
    }

    if (ts.isImportEqualsDeclaration(node)) {
      return ts.isExternalModuleReference(node.moduleReference)
        ? node.moduleReference.expression
        : undefined;
    }
  }

  return undefined;
}

export function isAlias(symbol: ts.Symbol): boolean {
  return (symbol.flags & ts.SymbolFlags.Alias) !== 0;
}

interface UntypedHop {
  declaration: ts.Node;
  resolvedFile: string | undefined;
}

function untypedHop(side: TargetSide, alias: ts.Symbol): UntypedHop | undefined {
  const declaration = alias.declarations?.[0];
  const specifier = declaration === undefined ? undefined : moduleSpecifierOf(declaration);

  if (
    declaration === undefined ||
    specifier === undefined ||
    !ts.isStringLiteralLike(specifier) ||
    side.checker.getSymbolAtLocation(specifier) !== undefined
  ) {
    return undefined;
  }

  return {
    declaration,
    resolvedFile: side.loaded.resolvedImport(declaration.getSourceFile().fileName, specifier.text),
  };
}

function hopTarget(
  side: TargetSide,
  { declaration, resolvedFile }: UntypedHop,
): Target | undefined {
  if (resolvedFile === undefined) {
    return {
      reason: side.isExternal(declaration.getSourceFile())
        ? UnresolvedReason.dependencyImportUnresolved
        : UnresolvedReason.unresolvedImport,
    };
  }

  return side.isExternalPath(resolvedFile) ? NO_EDGE : undefined;
}

function importGap(side: TargetSide, alias: ts.Symbol): Target | undefined {
  let current: ts.Symbol | undefined = alias;

  for (let hop = 0; current !== undefined && isAlias(current) && hop < MAX_ALIAS_HOPS; hop += 1) {
    const untyped = untypedHop(side, current);

    if (untyped !== undefined) {
      return hopTarget(side, untyped);
    }

    current = side.checker.getImmediateAliasedSymbol(current);
  }

  return undefined;
}

function importTarget(side: TargetSide, names: readonly ts.Node[]): Target | undefined {
  for (const name of names) {
    const symbol = side.checker.getSymbolAtLocation(name);
    const target = symbol !== undefined && isAlias(symbol) ? importGap(side, symbol) : undefined;

    if (target !== undefined) {
      return target;
    }
  }

  return undefined;
}

function isWrapper(node: ts.Node): node is ts.ParenthesizedExpression | ts.NonNullExpression {
  return ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node);
}

function unwrap(expression: ts.Expression): ts.Expression {
  let current = expression;

  while (isWrapper(current)) {
    current = current.expression;
  }

  return current;
}

export function outermostWrapper(node: ts.Node): ts.Node {
  let current = node;

  while (isWrapper(current.parent)) {
    current = current.parent;
  }

  return current;
}

function rootOf(expression: ts.Expression): ts.Expression {
  let current = unwrap(expression);

  while (
    ts.isPropertyAccessExpression(current) ||
    ts.isElementAccessExpression(current) ||
    ts.isCallExpression(current)
  ) {
    current = unwrap(current.expression);
  }

  return current;
}

function nameOf(expression: ts.Expression): ts.Node {
  const callee = unwrap(expression);

  if (ts.isPropertyAccessExpression(callee)) {
    return callee.name;
  }

  if (ts.isElementAccessExpression(callee)) {
    return callee.argumentExpression;
  }

  return ts.isQualifiedName(callee) ? callee.right : callee;
}

export function isLiteralKey(key: ts.Expression): key is ts.StringLiteralLike | ts.NumericLiteral {
  return ts.isStringLiteralLike(key) || ts.isNumericLiteral(key);
}

function isDynamicAccess(expression: ts.Expression): boolean {
  const callee = unwrap(expression);

  return ts.isElementAccessExpression(callee) && !isLiteralKey(callee.argumentExpression);
}

function resolvedSymbol(side: TargetSide, name: ts.Node): ts.Symbol | undefined {
  const symbol = side.checker.getSymbolAtLocation(name);

  return symbol !== undefined && isAlias(symbol) ? side.checker.getAliasedSymbol(symbol) : symbol;
}

interface RepoDeclaration {
  declaration: ts.Declaration;
  path: string;
}

function compareRepoDeclarations(left: RepoDeclaration, right: RepoDeclaration): number {
  return compareCodePoints(left.path, right.path) || left.declaration.pos - right.declaration.pos;
}

function repoDeclarations(side: TargetSide, symbol: ts.Symbol): ts.Declaration[] {
  return (symbol.declarations ?? [])
    .flatMap((declaration): RepoDeclaration[] => {
      const file = declaration.getSourceFile();
      const path = side.repoPath(file);

      return path === undefined || side.isExternal(file) ? [] : [{ declaration, path }];
    })
    .sort(compareRepoDeclarations)
    .map(({ declaration }) => declaration);
}

function declarationOf(side: TargetSide, symbol: ts.Symbol): ts.Declaration | undefined {
  return symbol.valueDeclaration ?? repoDeclarations(side, symbol)[0] ?? symbol.declarations?.[0];
}

function calleeReceiverType(side: TargetSide, expression: ts.Expression): ts.Type | undefined {
  const callee = unwrap(expression);

  return ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)
    ? side.checker.getTypeAtLocation(callee.expression)
    : undefined;
}

function declarationsOn(
  side: TargetSide,
  symbol: ts.Symbol,
  receiver: ts.Type | undefined,
): ts.Declaration[] {
  if (receiver?.isUnion() === true) {
    const inRepo = repoDeclarations(side, symbol);

    if (inRepo.length > 0) {
      return inRepo;
    }
  }

  const declaration = declarationOf(side, symbol);

  return declaration === undefined ? [] : [declaration];
}

function isAny(type: ts.Type): boolean {
  return (type.flags & ts.TypeFlags.Any) !== 0;
}

function hasAnyReceiver(side: TargetSide, expression: ts.Expression): boolean {
  const receiver = calleeReceiverType(side, expression);

  return receiver !== undefined && isAny(receiver);
}

function startsOutsideRepo(side: TargetSide, callee: ts.Expression): boolean {
  const symbol = resolvedSymbol(side, rootOf(callee));
  const declaration = symbol === undefined ? undefined : declarationOf(side, symbol);

  return declaration !== undefined && side.isExternal(declaration.getSourceFile());
}

function calleeDeclaration(
  side: TargetSide,
  expression: ts.Expression,
): ts.Declaration[] | { reason: UnresolvedReason } {
  const symbol = resolvedSymbol(side, nameOf(expression));

  if (symbol === undefined) {
    return {
      reason: hasAnyReceiver(side, expression)
        ? UnresolvedReason.anyTyped
        : UnresolvedReason.noSymbol,
    };
  }

  const receiver =
    symbol.valueDeclaration === undefined ? calleeReceiverType(side, expression) : undefined;
  const declarations = declarationsOn(side, symbol, receiver);

  if (declarations.length === 0) {
    return { reason: UnresolvedReason.noSymbol };
  }

  return isAny(side.checker.getTypeAtLocation(expression))
    ? { reason: UnresolvedReason.anyTyped }
    : declarations;
}

function parameterOf(declaration: ts.Node): ts.ParameterDeclaration | undefined {
  let current = declaration;

  while (
    ts.isBindingElement(current) ||
    ts.isObjectBindingPattern(current) ||
    ts.isArrayBindingPattern(current)
  ) {
    current = current.parent;
  }

  return ts.isParameter(current) ? current : undefined;
}

function isFunctionWrittenThere(declaration: ts.VariableDeclaration): boolean {
  const initializer =
    declaration.initializer === undefined ? undefined : unwrap(declaration.initializer);

  return (
    initializer !== undefined &&
    (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer))
  );
}

function isLocalVariable(declaration: ts.Declaration): boolean {
  let current: ts.Node = declaration;

  while (
    ts.isBindingElement(current) ||
    ts.isObjectBindingPattern(current) ||
    ts.isArrayBindingPattern(current)
  ) {
    current = current.parent;
  }

  if (
    !ts.isVariableDeclaration(current) ||
    ts.findAncestor(current, ts.isFunctionLike) === undefined
  ) {
    return false;
  }

  return current !== declaration || !isFunctionWrittenThere(current);
}

function isUnsetFunctionProperty(declaration: ts.Declaration): boolean {
  return (
    ts.isPropertyDeclaration(declaration) &&
    declaration.initializer === undefined &&
    declaration.type !== undefined &&
    ts.isFunctionTypeNode(declaration.type)
  );
}

function isAbstract(declaration: ts.Declaration): boolean {
  return (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Abstract) !== 0;
}

function memberReason(declaration: ts.Declaration): UnresolvedReason | undefined {
  const parameter = parameterOf(declaration);

  if (parameter !== undefined) {
    return hasInjectionToken(parameter)
      ? UnresolvedReason.injectionToken
      : UnresolvedReason.callbackParameter;
  }

  if (isLocalVariable(declaration)) {
    return UnresolvedReason.localVariable;
  }

  if (isUnsetFunctionProperty(declaration)) {
    return UnresolvedReason.callbackProperty;
  }

  if (ts.isMethodSignature(declaration) || ts.isPropertySignature(declaration)) {
    return UnresolvedReason.interfaceMember;
  }

  return isAbstract(declaration) ? UnresolvedReason.abstractMember : undefined;
}

function hasInjectedReceiver(side: TargetSide, expression: ts.Expression): boolean {
  const callee = unwrap(expression);

  if (!ts.isPropertyAccessExpression(callee) && !ts.isElementAccessExpression(callee)) {
    return false;
  }

  const receiver = resolvedSymbol(side, nameOf(callee.expression));
  const declaration = receiver === undefined ? undefined : declarationOf(side, receiver);

  if (declaration === undefined) {
    return false;
  }

  if (ts.isPropertyDeclaration(declaration)) {
    return isTokenInjected(side, declaration);
  }

  const parameter = parameterOf(declaration);

  return parameter !== undefined && hasInjectionToken(parameter);
}

function isTokenInjected(side: TargetSide, property: ts.PropertyDeclaration): boolean {
  const token = injectedToken(property);

  if (token === undefined) {
    return false;
  }

  const symbol = resolvedSymbol(side, token);
  const declaration = symbol === undefined ? undefined : declarationOf(side, symbol);

  return declaration === undefined || !ts.isClassLike(declaration);
}

function isStateSetter(side: TargetSide, declaration: ts.Declaration): boolean {
  return isReactStateSetter(declaration, {
    checker: side.checker,
    symbolOf: (name) => resolvedSymbol(side, name),
    moduleSpecifierOf,
  });
}

export function calleeTargets(side: TargetSide, callee: ts.Expression, repoId: string): Target[] {
  if (callee.kind === ts.SyntaxKind.SuperKeyword) {
    return superTargets(side, callee, repoId);
  }

  const fromImport = importTarget(side, [nameOf(callee), rootOf(callee)]);

  if (fromImport !== undefined) {
    return [fromImport];
  }

  if (isDynamicAccess(callee)) {
    return [{ reason: UnresolvedReason.dynamicPropertyAccess }];
  }

  const declarations = calleeDeclaration(side, callee);

  if (!('reason' in declarations)) {
    return declarations.map((declaration) =>
      declarationTarget(side, { callee, declaration, repoId }),
    );
  }

  return declarations.reason === UnresolvedReason.anyTyped && startsOutsideRepo(side, callee)
    ? [NO_EDGE]
    : [declarations];
}

function declarationTarget(
  side: TargetSide,
  {
    callee,
    declaration,
    repoId,
  }: { callee: ts.Expression; declaration: ts.Declaration; repoId: string },
): Target {
  if (side.isExternal(declaration.getSourceFile())) {
    return NO_EDGE;
  }

  const reason =
    memberReason(declaration) ??
    (hasInjectedReceiver(side, callee) ? UnresolvedReason.injectionToken : undefined);

  if (reason === UnresolvedReason.localVariable && isStateSetter(side, declaration)) {
    return NO_EDGE;
  }

  return reason === undefined ? side.locate(constructed(callee, declaration), repoId) : { reason };
}

function constructed(callee: ts.Expression, declaration: ts.Declaration): ts.Declaration {
  const { parent } = callee;
  const isNew = ts.isNewExpression(parent) && parent.expression === callee;

  return (
    (isNew && ts.isClassLike(declaration) ? ownConstructor(declaration) : undefined) ?? declaration
  );
}

function constructedTarget(
  side: TargetSide,
  declaration: ts.ClassLikeDeclaration,
  repoId: string,
): Target {
  return side.isExternal(declaration.getSourceFile())
    ? NO_EDGE
    : side.locate(ownConstructor(declaration) ?? declaration, repoId);
}

function superTargets(side: TargetSide, callee: ts.Expression, repoId: string): Target[] {
  const owner = ts.findAncestor(callee, ts.isClassLike);
  const base = owner === undefined ? undefined : extendedBase(owner);

  if (base === undefined) {
    return [{ reason: UnresolvedReason.noSymbol }];
  }

  return basesOf(side.checker, base).flatMap((part) =>
    'baseClass' in part
      ? [constructedTarget(side, part.baseClass, repoId)]
      : inheritedTargets(side, part, repoId),
  );
}

function identifiersIn(node: ts.Node): ts.Identifier[] {
  if (ts.isIdentifier(node)) {
    return [node];
  }

  const found: ts.Identifier[] = [];

  ts.forEachChild(node, (child) => {
    found.push(...identifiersIn(child));
  });

  return found;
}

function importGapWithin(side: TargetSide, expression: ts.Expression): Target | undefined {
  for (const identifier of identifiersIn(expression)) {
    const target = importTarget(side, [identifier]);

    if (target !== undefined && 'reason' in target) {
      return target;
    }
  }

  return undefined;
}

function hasUndeclaredRoot(side: TargetSide, base: ts.Expression): boolean {
  const root = rootOf(base);

  return ts.isIdentifier(root) && side.checker.getSymbolAtLocation(root) === undefined;
}

function untypedBaseTarget(side: TargetSide, base: ts.Expression): Target {
  if (side.isExternal(base.getSourceFile()) || importTarget(side, [rootOf(base)]) === NO_EDGE) {
    return NO_EDGE;
  }

  return (
    importGapWithin(side, base) ??
    (startsOutsideRepo(side, base) ? NO_EDGE : { reason: UnresolvedReason.anyTyped })
  );
}

function isTypeOnly(declaration: ts.Node): boolean {
  return (
    ts.isConstructSignatureDeclaration(declaration) ||
    ts.isTypeNode(declaration) ||
    ts.isJSDocSignature(declaration)
  );
}

function constructorTarget(side: TargetSide, declaration: ts.Node, repoId: string): Target {
  if (side.isExternal(declaration.getSourceFile())) {
    return NO_EDGE;
  }

  return isTypeOnly(declaration)
    ? { reason: UnresolvedReason.interfaceMember }
    : side.locate(declaration, repoId);
}

function inheritedTargets(side: TargetSide, inherited: Inherited, repoId: string): Target[] {
  if ('declarations' in inherited) {
    return inherited.declarations.map((declaration) =>
      constructorTarget(side, declaration, repoId),
    );
  }

  if ('untypedBase' in inherited) {
    return [untypedBaseTarget(side, inherited.untypedBase)];
  }

  const { parameter } = inherited;

  return side.isExternal(parameter.getSourceFile())
    ? [NO_EDGE]
    : [{ reason: memberReason(parameter) ?? UnresolvedReason.callbackParameter }];
}

export function inheritedConstructorTargets(
  side: TargetSide,
  declaration: ts.ClassLikeDeclaration,
  repoId: string,
): Target[] {
  const base = ownConstructor(declaration) === undefined ? extendedBase(declaration) : undefined;

  if (base === undefined) {
    return [];
  }

  const listedByWalk = importGapWithin(side, base) !== undefined || hasUndeclaredRoot(side, base);

  return inheritedConstructors(side.checker, base).flatMap((inherited) =>
    listedByWalk && 'untypedBase' in inherited && inherited.untypedBase === base
      ? []
      : inheritedTargets(side, inherited, repoId),
  );
}

function leftmostName(name: ts.EntityName | ts.Expression): ts.Node {
  let current: ts.Node = name;

  while (ts.isQualifiedName(current) || ts.isPropertyAccessExpression(current)) {
    current = ts.isQualifiedName(current) ? current.left : current.expression;
  }

  return current;
}

function rightmostName(name: ts.EntityName | ts.Expression): ts.Node {
  if (ts.isQualifiedName(name)) {
    return name.right;
  }

  return ts.isPropertyAccessExpression(name) ? name.name : name;
}

export function typeTarget(
  side: TargetSide,
  name: ts.EntityName | ts.Expression,
  repoId: string,
): Target {
  const right = rightmostName(name);
  const fromImport = importTarget(side, [right, leftmostName(name)]);

  if (fromImport !== undefined) {
    return fromImport;
  }

  const symbol = resolvedSymbol(side, right);
  const declaration = symbol === undefined ? undefined : declarationOf(side, symbol);

  if (declaration === undefined) {
    return { reason: UnresolvedReason.noSymbol };
  }

  if (side.isExternal(declaration.getSourceFile()) || ts.isTypeParameterDeclaration(declaration)) {
    return NO_EDGE;
  }

  return side.locate(declaration, repoId);
}

function isModuleLevelVariable(declaration: ts.Declaration): boolean {
  if (!ts.isVariableDeclaration(declaration)) {
    return false;
  }

  const statement = declaration.parent.parent;

  return (
    ts.isVariableStatement(statement) &&
    (ts.isSourceFile(statement.parent) || ts.isModuleBlock(statement.parent))
  );
}

function isIndexedMemberOrEnum(side: TargetSide, declaration: ts.Declaration): boolean {
  return (
    (ts.isPropertyDeclaration(declaration) ||
      ts.isAccessor(declaration) ||
      ts.isEnumDeclaration(declaration)) &&
    side.index(declaration.getSourceFile()).names.has(declaration)
  );
}

function isReferenceable(side: TargetSide, declaration: ts.Declaration): boolean {
  return (
    ts.isFunctionDeclaration(declaration) ||
    ts.isMethodDeclaration(declaration) ||
    ts.isClassDeclaration(declaration) ||
    isModuleLevelVariable(declaration) ||
    isIndexedMemberOrEnum(side, declaration)
  );
}

export type ValueName =
  ts.Identifier | ts.PrivateIdentifier | ts.StringLiteralLike | ts.NumericLiteral;

export function isShorthandBinding(name: ts.Node): boolean {
  const { parent } = name;

  return (
    ts.isBindingElement(parent) &&
    parent.name === name &&
    parent.propertyName === undefined &&
    parent.dotDotDotToken === undefined &&
    ts.isObjectBindingPattern(parent.parent)
  );
}

function keyOwner(name: ValueName): ts.Node {
  return ts.isComputedPropertyName(name.parent) ? name.parent.parent : name.parent;
}

function isMemberKey(name: ValueName): boolean {
  const owner = keyOwner(name);

  return isLiteralKey(name) && (ts.isElementAccessExpression(owner) || ts.isBindingElement(owner));
}

function valueReceiver(name: ValueName): ts.Node | undefined {
  const parent = keyOwner(name);

  if (ts.isBindingElement(parent)) {
    return parent.parent;
  }

  return ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)
    ? parent.expression
    : undefined;
}

function valueReceiverType(side: TargetSide, name: ValueName): ts.Type | undefined {
  const receiver = valueReceiver(name);

  if (receiver === undefined) {
    return undefined;
  }

  const apparent = side.checker.getApparentType(side.checker.getTypeAtLocation(receiver));

  return side.checker.getNonNullableType(apparent);
}

function valueSymbolAt(side: TargetSide, name: ValueName): ts.Symbol | undefined {
  if (isShorthandBinding(name) || isMemberKey(name)) {
    return valueReceiverType(side, name)?.getProperty(name.text);
  }

  return ts.isShorthandPropertyAssignment(name.parent)
    ? side.checker.getShorthandAssignmentValueSymbol(name.parent)
    : side.checker.getSymbolAtLocation(name);
}

/** What a class member named from outside TypeScript, such as a template binding, targets. */
export function memberTarget(
  side: TargetSide,
  member: ts.Symbol,
  options: { repoId: string; isCall: boolean },
): Target {
  const declaration = declarationOf(side, member);

  if (declaration === undefined) {
    return { reason: UnresolvedReason.noSymbol };
  }

  if (side.isExternal(declaration.getSourceFile())) {
    return NO_EDGE;
  }

  const reason = options.isCall ? memberReason(declaration) : undefined;

  if (reason !== undefined) {
    return { reason };
  }

  return parameterOf(declaration) === undefined
    ? side.locate(declaration, options.repoId)
    : NO_EDGE;
}

function referenceableDeclaration(
  side: TargetSide,
  symbol: ts.Symbol,
  declaration: ts.Declaration,
): ts.Declaration | undefined {
  return !side.isExternal(declaration.getSourceFile()) && isReferenceable(side, declaration)
    ? declaration
    : repoDeclarations(side, symbol).find((candidate) => isReferenceable(side, candidate));
}

export function referenceTargets(side: TargetSide, name: ValueName, repoId: string): Target[] {
  const raw = valueSymbolAt(side, name);
  const alias = raw !== undefined && isAlias(raw);
  const fromImport = alias ? importGap(side, raw) : undefined;

  if (fromImport !== undefined) {
    return [fromImport];
  }

  const symbol = alias ? side.checker.getAliasedSymbol(raw) : raw;

  if (symbol === undefined) {
    return [];
  }

  return declarationsOn(side, symbol, valueReceiverType(side, name))
    .flatMap((declaration) => referenceableDeclaration(side, symbol, declaration) ?? [])
    .map((declaration) => side.locate(declaration, repoId));
}

function classOf(type: ts.Type): ts.Type {
  const isReference =
    (type.flags & ts.TypeFlags.Object) !== 0 &&
    ((type as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference) !== 0;

  return isReference ? (type as ts.TypeReference).target : type;
}

function isRepoInstance(side: TargetSide, type: ts.Type): boolean {
  const apparent = side.checker.getApparentType(type);

  if (side.checker.getIndexInfosOfType(apparent).length > 0) {
    return false;
  }

  if (apparent.isUnionOrIntersection()) {
    return apparent.types.some((part) => isRepoInstance(side, part));
  }

  const instanceOf = classOf(apparent);

  return (
    instanceOf.isClass() &&
    (instanceOf.symbol.declarations ?? []).some(
      (declaration) => ts.isClassLike(declaration) && !side.isExternal(declaration.getSourceFile()),
    )
  );
}

export function dynamicKeyTarget(side: TargetSide, receiver: ts.Node): Target {
  return isRepoInstance(side, side.checker.getTypeAtLocation(receiver))
    ? { reason: UnresolvedReason.dynamicPropertyAccess }
    : NO_EDGE;
}
