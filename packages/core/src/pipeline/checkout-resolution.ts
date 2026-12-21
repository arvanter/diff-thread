import { readdirSync } from 'node:fs';
import { posix } from 'node:path';
import { ts, type ResolutionHost, type ResolutionHostFactory } from 'ts-morph';
import { compareCodePoints, slashed } from '../util/index.js';
import type { Side } from '../types/index.js';

export interface SideContext {
  side: Side;
  project: string;
  root: string;
  checkout: string;
}

export type GapKind =
  'not-installed' | 'outside-node-modules' | 'outside-root' | 'alias' | 'subpath' | 'type-package';

export interface ResolutionGap {
  specifier: string;
  kind: GapKind;
  containingFile: string;
}

export interface CheckoutResolution {
  factory: ResolutionHostFactory;
  gaps: ResolutionGap[];
  dependenciesOf: (file: ts.SourceFile) => string[];
  typeSeeds: () => string[];
  resolvedImport: (containingFile: string, specifier: string) => string | undefined;
  resolveFrom: (file: ts.SourceFile, specifier: string) => string | undefined;
}

type SpecifierKind = 'relative' | 'alias' | 'subpath' | 'bare';

type ModuleNamesArgs = Parameters<NonNullable<ResolutionHost['resolveModuleNames']>>;

type TypeDirectivesArgs = Parameters<NonNullable<ResolutionHost['resolveTypeReferenceDirectives']>>;

interface Resolver {
  context: SideContext;
  real: ts.ModuleResolutionHost;
  worktreeOnly: ts.ModuleResolutionHost;
  worktreeCache: ts.ModuleResolutionCache;
  checkoutCache: ts.ModuleResolutionCache;
  formats: Map<string, FileFormat>;
  packageTypes: Map<string, string | undefined>;
  listings: Map<string, string[]>;
  gaps: ResolutionGap[];
  recorded: Set<string>;
  resolvedImports: Map<string, string>;
  getOptions: () => ts.CompilerOptions;
}

interface FileFormat {
  implied: ts.ResolutionMode;
  emit: ts.ResolutionMode;
  fallback: ts.ResolutionMode;
}

interface Request {
  name: string;
  containingFile: string;
  mode: ts.ResolutionMode;
}

function canonical(path: string): string {
  return ts.sys.useCaseSensitiveFileNames ? path : path.toLowerCase();
}

/** A key that is equal for two spellings of the same path on this file system. */
export function pathKey(path: string): string {
  return canonical(slashed(path));
}

const INFERRED_TYPES_FILE = '__inferred type names__.ts';

const TS_EXTENSIONS: ReadonlySet<string> = new Set([
  ts.Extension.Ts,
  ts.Extension.Tsx,
  ts.Extension.Dts,
  ts.Extension.Mts,
  ts.Extension.Cts,
  ts.Extension.Dmts,
  ts.Extension.Dcts,
]);

function record(resolver: Resolver, request: Request, kind: GapKind): void {
  const key = `${kind} ${request.name}`;

  if (!resolver.recorded.has(key)) {
    resolver.recorded.add(key);
    resolver.gaps.push({ specifier: request.name, kind, containingFile: request.containingFile });
  }
}

function withSlash(root: string): string {
  return root.endsWith('/') ? root : `${root}/`;
}

function relativeUnder(path: string, root: string): string | undefined {
  const normal = slashed(path);
  const prefix = withSlash(root);

  return canonical(normal).startsWith(canonical(prefix)) ? normal.slice(prefix.length) : undefined;
}

function listing(resolver: Resolver, dir: string): string[] {
  const cached = resolver.listings.get(dir);

  if (cached !== undefined) {
    return cached;
  }

  let entries: string[];

  try {
    entries = readdirSync(dir);
  } catch {
    entries = [];
  }

  resolver.listings.set(dir, entries);

  return entries;
}

function hasExactCase(resolver: Resolver, path: string): boolean {
  const { root, checkout } = resolver.context;
  const base = relativeUnder(path, root) !== undefined ? root : checkout;
  const rest = relativeUnder(path, base);

  if (ts.sys.useCaseSensitiveFileNames || rest === undefined) {
    return true;
  }

  let dir = base;

  for (const segment of rest.split('/')) {
    if (!listing(resolver, dir).includes(segment)) {
      return false;
    }

    dir = `${withSlash(dir)}${segment}`;
  }

  return true;
}

function hasNodeModulesSegment(path: string): boolean {
  return slashed(path).split('/').includes('node_modules');
}

export function toCheckout(path: string, context: SideContext): string {
  const rest = relativeUnder(path, context.root);

  return rest !== undefined && hasNodeModulesSegment(rest)
    ? `${withSlash(context.checkout)}${rest}`
    : path;
}

function within(path: string, root: string): boolean {
  const same = canonical(withSlash(slashed(path))) === canonical(withSlash(root));

  return same || relativeUnder(path, root) !== undefined;
}

export function isInsideRoots(path: string, context: SideContext): boolean {
  return within(path, context.root) || within(path, context.checkout);
}

function diskHost(): ts.ModuleResolutionHost {
  return {
    fileExists: (path) => ts.sys.fileExists(path),
    readFile: (path) => ts.sys.readFile(path),
    directoryExists: (path) => ts.sys.directoryExists(path),
    realpath: (path) => ts.sys.realpath?.(path) ?? path,
    getCurrentDirectory: () => ts.sys.getCurrentDirectory(),
    getDirectories: (path) => ts.sys.getDirectories(path),
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
  };
}

function hidingHost(
  host: ts.ModuleResolutionHost,
  context: SideContext,
  hidden: (path: string) => boolean,
): ts.ModuleResolutionHost {
  return {
    fileExists: (path) => !hidden(path) && host.fileExists(path),
    readFile: (path) => (hidden(path) ? undefined : host.readFile(path)),
    directoryExists: (path) => !hidden(path) && (host.directoryExists?.(path) ?? true),
    realpath: (path) => host.realpath?.(path) ?? path,
    getCurrentDirectory: () => host.getCurrentDirectory?.() ?? context.root,
    getDirectories: (path) => (hidden(path) ? [] : (host.getDirectories?.(path) ?? [])),
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
  };
}

function matchesPathsKey(name: string, paths: ts.MapLike<string[]> | undefined): boolean {
  return Object.keys(paths ?? {}).some((key) => {
    const star = key.indexOf('*');

    return star === -1
      ? name === key
      : name.length >= key.length - 1 &&
          name.startsWith(key.slice(0, star)) &&
          name.endsWith(key.slice(star + 1));
  });
}

export function isRelative(specifier: string): boolean {
  return /^(\.\.?(\/|$)|\/|[a-zA-Z]:)/.test(specifier);
}

function specifierKind(name: string, options: ts.CompilerOptions): SpecifierKind {
  if (isRelative(name)) {
    return 'relative';
  }

  if (matchesPathsKey(name, options.paths)) {
    return 'alias';
  }

  return name.startsWith('#') ? 'subpath' : 'bare';
}

function gapOf(resolvedFileName: string | undefined, resolver: Resolver): GapKind | undefined {
  if (resolvedFileName === undefined) {
    return 'not-installed';
  }

  const realPath =
    resolver.getOptions().preserveSymlinks === true
      ? (resolver.real.realpath?.(resolvedFileName) ?? resolvedFileName)
      : resolvedFileName;
  const rest = relativeUnder(realPath, resolver.context.checkout);

  if (rest === undefined) {
    return 'outside-root';
  }

  return hasNodeModulesSegment(rest) ? undefined : 'outside-node-modules';
}

function fromInstalled<T extends { resolvedFileName?: string | undefined }>(
  resolved: T | undefined,
  resolver: Resolver,
  request: Request,
): T | undefined {
  const fileName = resolved?.resolvedFileName;

  if (fileName === undefined) {
    return undefined;
  }

  const gap = gapOf(fileName, resolver);

  if (gap === undefined) {
    return resolved;
  }

  record(resolver, request, gap);

  return undefined;
}

function checkoutFileFor(containingFile: string, context: SideContext): string {
  const rest = relativeUnder(containingFile, context.root);

  return rest === undefined ? containingFile : `${withSlash(context.checkout)}${rest}`;
}

function moduleFromCheckout(
  resolver: Resolver,
  request: Request & { kind: 'bare' | 'alias' },
  options: ts.CompilerOptions,
): ts.ResolvedModuleFull | undefined {
  const resolved = ts.resolveModuleName(
    request.name,
    checkoutFileFor(request.containingFile, resolver.context),
    options,
    resolver.real,
    resolver.checkoutCache,
    undefined,
    request.mode,
  ).resolvedModule;
  const gap = gapOf(resolved?.resolvedFileName, resolver);

  if (gap === undefined) {
    return resolved;
  }

  record(resolver, request, request.kind === 'alias' ? 'alias' : gap);

  return undefined;
}

function resolveModule(
  resolver: Resolver,
  request: Request,
  options: ts.CompilerOptions,
): ts.ResolvedModuleFull | undefined {
  const { name, containingFile, mode } = request;

  if (hasNodeModulesSegment(containingFile)) {
    const { real, checkoutCache } = resolver;
    const resolved = ts.resolveModuleName(
      name,
      containingFile,
      options,
      real,
      checkoutCache,
      undefined,
      mode,
    );

    return fromInstalled(resolved.resolvedModule, resolver, request);
  }

  const { worktreeOnly, worktreeCache } = resolver;
  const local = ts.resolveModuleName(
    name,
    containingFile,
    options,
    worktreeOnly,
    worktreeCache,
    undefined,
    mode,
  );

  if (local.resolvedModule !== undefined) {
    return hasExactCase(resolver, local.resolvedModule.resolvedFileName)
      ? local.resolvedModule
      : undefined;
  }

  const kind = specifierKind(name, options);

  if (kind === 'bare' || kind === 'alias') {
    return moduleFromCheckout(resolver, { ...request, kind }, options);
  }

  if (kind !== 'relative') {
    record(resolver, request, kind);
  }

  return undefined;
}

const PROBE = ts.createSourceFile('probe.ts', "import 'probe';", ts.ScriptTarget.Latest, true);

function importSyntaxMatters(options: ts.CompilerOptions): boolean {
  const [statement] = PROBE.statements;

  return (
    isNodeModuleKind(options) ||
    (statement !== undefined &&
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      ts.getModeForUsageLocation(PROBE, statement.moduleSpecifier, options) !== undefined)
  );
}

function isNodeModuleKind(options: ts.CompilerOptions): boolean {
  const kind = options.module;

  return kind !== undefined && kind >= ts.ModuleKind.Node16 && kind <= ts.ModuleKind.NodeNext;
}

function typeField(path: string, manifest: string): string | undefined {
  const result = ts.parseConfigFileTextToJson(path, manifest);
  const parsed: unknown = result.error === undefined ? result.config : undefined;

  return typeof parsed === 'object' &&
    parsed !== null &&
    'type' in parsed &&
    typeof parsed.type === 'string'
    ? parsed.type
    : undefined;
}

function nearestPackageType(resolver: Resolver, dir: string): string | undefined {
  const path = `${withSlash(dir)}package.json`;
  const manifest = resolver.real.readFile(path);

  if (manifest !== undefined) {
    return typeField(path, manifest);
  }

  const parent = posix.dirname(dir);
  const atTop = parent === dir || !isInsideRoots(parent, resolver.context);

  return atTop ? undefined : packageType(resolver, parent);
}

function packageType(resolver: Resolver, dir: string): string | undefined {
  const key = pathKey(dir);

  if (!resolver.packageTypes.has(key)) {
    resolver.packageTypes.set(key, nearestPackageType(resolver, dir));
  }

  return resolver.packageTypes.get(key);
}

function emitFormat(
  resolver: Resolver,
  fileName: string,
  implied: ts.ResolutionMode,
): ts.ResolutionMode {
  if (implied === ts.ModuleKind.ESNext) {
    return implied;
  }

  const commonJs =
    implied === ts.ModuleKind.CommonJS &&
    (/\.c[jt]s$/.test(fileName) ||
      packageType(resolver, posix.dirname(slashed(fileName))) === 'commonjs');

  return commonJs ? ts.ModuleKind.CommonJS : undefined;
}

function formatOf(resolver: Resolver, fileName: string, options: ts.CompilerOptions): FileFormat {
  const { formats, checkoutCache, real } = resolver;
  const key = [options.module, options.moduleResolution, options.target, pathKey(fileName)].join(
    '\0',
  );
  const cached = formats.get(key);

  if (cached !== undefined) {
    return cached;
  }

  const cache = checkoutCache.getPackageJsonInfoCache();
  const implied = ts.getImpliedNodeFormatForFile(fileName, cache, real, options);
  const emit = isNodeModuleKind(options) ? implied : emitFormat(resolver, fileName, implied);
  const format = { implied, emit, fallback: importSyntaxMatters(options) ? emit : undefined };

  formats.set(key, format);

  return format;
}

function isRequireOrImportCall(node: ts.Node, inJavaScript: boolean): node is ts.CallExpression {
  return (
    ts.isCallExpression(node) &&
    (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (inJavaScript && ts.isIdentifier(node.expression) && node.expression.text === 'require'))
  );
}

function referenceExpression(node: ts.Node, inJavaScript: boolean): ts.Node | undefined {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    return node.moduleSpecifier;
  }

  if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
    return node.moduleReference.expression;
  }

  if (isRequireOrImportCall(node, inJavaScript)) {
    return node.arguments[0];
  }

  return ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)
    ? node.argument.literal
    : undefined;
}

export function moduleReferences(file: ts.SourceFile): ts.StringLiteralLike[] {
  const inJavaScript = /\.[cm]?jsx?$/.test(file.fileName);
  const references: ts.StringLiteralLike[] = [];

  const visit = (node: ts.Node): void => {
    const expression = referenceExpression(node, inJavaScript);

    if (expression !== undefined && ts.isStringLiteralLike(expression)) {
      references.push(expression);
    }

    ts.forEachChild(node, visit);
  };

  visit(file);

  return references;
}

function commonJsMode(
  file: ts.SourceFile,
  literal: ts.StringLiteralLike,
  options: ts.CompilerOptions,
): ts.ResolutionMode {
  const importCall =
    ts.isCallExpression(literal.parent) &&
    literal.parent.expression.kind === ts.SyntaxKind.ImportKeyword;
  const preserved = importCall && options.module === ts.ModuleKind.Preserve;

  return (
    ts.getModeForUsageLocation(file, literal, {}) ??
    (preserved ? ts.ModuleKind.ESNext : ts.ModuleKind.CommonJS)
  );
}

function withFormat(file: ts.SourceFile, format: ts.ResolutionMode): ts.SourceFile {
  return Object.assign(Object.create(file) as ts.SourceFile, { impliedNodeFormat: format });
}

function usageModes(
  file: ts.SourceFile,
  format: FileFormat,
  options: ts.CompilerOptions,
): [string, ts.ResolutionMode][] {
  const nodeKind = isNodeModuleKind(options);
  const commonJs = !nodeKind && format.emit === ts.ModuleKind.CommonJS;
  const standIn = withFormat(file, nodeKind ? format.implied : undefined);
  const seen = new Set<string>();
  const modes: [string, ts.ResolutionMode][] = [];

  for (const literal of moduleReferences(file)) {
    if (!seen.has(literal.text)) {
      const mode = ts.getModeForUsageLocation(standIn, literal, options);

      seen.add(literal.text);
      modes.push([
        literal.text,
        commonJs && mode !== undefined ? commonJsMode(standIn, literal, options) : mode,
      ]);
    }
  }

  return modes;
}

function moduleDependencies(resolver: Resolver, file: ts.SourceFile): string[] {
  const options = resolver.getOptions();
  const format = formatOf(resolver, file.fileName, options);
  const dependencies: string[] = [];

  for (const [name, mode] of usageModes(file, format, options)) {
    const resolved = resolveModule(
      resolver,
      { name, containingFile: file.fileName, mode },
      options,
    );

    if (resolved !== undefined && TS_EXTENSIONS.has(resolved.extension)) {
      dependencies.push(resolved.resolvedFileName);
    }
  }

  return dependencies;
}

function referenceDependencies(resolver: Resolver, file: ts.SourceFile): string[] {
  const options = resolver.getOptions();
  const format = formatOf(resolver, file.fileName, options);
  const dependencies: string[] = [];

  for (const reference of file.referencedFiles) {
    const path = posix.join(posix.dirname(slashed(file.fileName)), slashed(reference.fileName));

    if (
      /\.[mc]?tsx?$/.test(path) &&
      resolver.real.fileExists(path) &&
      hasExactCase(resolver, path)
    ) {
      dependencies.push(path);
    }
  }

  for (const reference of file.typeReferenceDirectives) {
    const mode = reference.resolutionMode ?? format.fallback;
    const request = { name: reference.fileName, containingFile: file.fileName, mode };
    const resolved = resolveTypeDirective(resolver, request, options)?.resolvedFileName;

    if (resolved !== undefined) {
      dependencies.push(resolved);
    }
  }

  return dependencies;
}

function typeSeeds(resolver: Resolver): string[] {
  const options = resolver.getOptions();
  const names = options.types ?? ts.getAutomaticTypeDirectiveNames(options, resolver.real);
  const configFile = options.configFilePath;
  const configDir =
    typeof configFile === 'string' ? posix.dirname(slashed(configFile)) : resolver.context.root;
  const containingFile = `${configDir}/${INFERRED_TYPES_FILE}`;
  const seeds: string[] = [];

  for (const name of [...names].sort(compareCodePoints)) {
    const request = { name, containingFile, mode: undefined };
    const resolved = resolveTypeDirective(resolver, request, options)?.resolvedFileName;

    if (resolved !== undefined) {
      seeds.push(resolved);
    }
  }

  return seeds;
}

function importKey(containingFile: string, specifier: string): string {
  return `${containingFile}\n${specifier}`;
}

function resolveModuleNames(
  resolver: Resolver,
  args: ModuleNamesArgs,
): (ts.ResolvedModuleFull | undefined)[] {
  const [names, containingFile, , , options, sourceFile] = args;
  const format = formatOf(resolver, containingFile, options);
  const modes =
    sourceFile === undefined
      ? new Map<string, ts.ResolutionMode>()
      : new Map(usageModes(sourceFile, format, options));

  return names.map((name) => {
    const resolved = resolveModule(
      resolver,
      { name, containingFile, mode: modes.has(name) ? modes.get(name) : format.fallback },
      options,
    );

    if (resolved !== undefined) {
      resolver.resolvedImports.set(importKey(containingFile, name), resolved.resolvedFileName);
    }

    return resolved;
  });
}

function resolveFrom(
  resolver: Resolver,
  file: ts.SourceFile,
  specifier: string,
): string | undefined {
  const quiet: Resolver = { ...resolver, gaps: [], recorded: new Set() };
  const options = resolver.getOptions();
  const format = formatOf(quiet, file.fileName, options);
  const modes = new Map(usageModes(file, format, options));
  const mode = modes.has(specifier) ? modes.get(specifier) : format.fallback;

  return resolveModule(quiet, { name: specifier, containingFile: file.fileName, mode }, options)
    ?.resolvedFileName;
}

function typeFromCheckout(
  resolver: Resolver,
  request: Request,
  options: ts.CompilerOptions,
): ts.ResolvedTypeReferenceDirective | undefined {
  const resolved = ts.resolveTypeReferenceDirective(
    request.name,
    checkoutFileFor(request.containingFile, resolver.context),
    options,
    resolver.real,
    undefined,
    undefined,
    request.mode,
  ).resolvedTypeReferenceDirective;
  const gap = gapOf(resolved?.resolvedFileName, resolver);

  if (gap === undefined) {
    return resolved;
  }

  record(resolver, request, gap === 'not-installed' ? 'type-package' : gap);

  return undefined;
}

function resolveTypeDirective(
  resolver: Resolver,
  request: Request,
  options: ts.CompilerOptions,
): ts.ResolvedTypeReferenceDirective | undefined {
  const { name, containingFile, mode } = request;
  const inNodeModules = hasNodeModulesSegment(containingFile);
  const host = inNodeModules ? resolver.real : resolver.worktreeOnly;
  const resolved = ts.resolveTypeReferenceDirective(
    name,
    containingFile,
    options,
    host,
    undefined,
    undefined,
    mode,
  ).resolvedTypeReferenceDirective;

  const fileName = resolved?.resolvedFileName;
  const inCheckout =
    fileName !== undefined && relativeUnder(fileName, resolver.context.checkout) !== undefined;

  if (inNodeModules || inCheckout) {
    return fromInstalled(resolved, resolver, request);
  }

  return fileName !== undefined ? resolved : typeFromCheckout(resolver, request, options);
}

function resolveTypeDirectives(
  resolver: Resolver,
  args: TypeDirectivesArgs,
): (ts.ResolvedTypeReferenceDirective | undefined)[] {
  const [names, containingFile, , options] = args;
  const fallback =
    posix.basename(slashed(containingFile)) === INFERRED_TYPES_FILE
      ? undefined
      : formatOf(resolver, containingFile, options).fallback;

  return names.map((entry) => {
    const name = typeof entry === 'string' ? entry : entry.fileName;
    const mode = typeof entry === 'string' ? fallback : (entry.resolutionMode ?? fallback);

    return resolveTypeDirective(resolver, { name, containingFile, mode }, options);
  });
}

export function createCheckoutResolution(context: SideContext): CheckoutResolution {
  const gaps: ResolutionGap[] = [];
  let created: Resolver | undefined;

  const active = (): Resolver => {
    if (created === undefined) {
      throw new Error('the resolution host is used before its Project exists');
    }

    return created;
  };

  const factory: ResolutionHostFactory = (_projectHost, getCompilerOptions) => {
    const options = getCompilerOptions();
    const disk = diskHost();
    const resolver: Resolver = {
      context,
      real: hidingHost(disk, context, (path) => !isInsideRoots(path, context)),
      worktreeOnly: hidingHost(
        disk,
        context,
        (path) =>
          !isInsideRoots(path, context) ||
          (hasNodeModulesSegment(path) && within(path, context.root)),
      ),
      worktreeCache: ts.createModuleResolutionCache(context.root, canonical, options),
      checkoutCache: ts.createModuleResolutionCache(context.checkout, canonical, options),
      formats: new Map(),
      packageTypes: new Map(),
      listings: new Map(),
      gaps,
      recorded: new Set(),
      resolvedImports: new Map(),
      getOptions: getCompilerOptions,
    };

    created = resolver;

    return {
      resolveModuleNames: (...args) => resolveModuleNames(resolver, args),
      resolveTypeReferenceDirectives: (...args) => resolveTypeDirectives(resolver, args),
    };
  };

  return {
    factory,
    gaps,
    dependenciesOf: (file) => [
      ...moduleDependencies(active(), file),
      ...referenceDependencies(active(), file),
    ],
    typeSeeds: () => typeSeeds(active()),
    resolvedImport: (containingFile, specifier) =>
      active().resolvedImports.get(importKey(containingFile, specifier)),
    resolveFrom: (file, specifier) => resolveFrom(active(), file, specifier),
  };
}
