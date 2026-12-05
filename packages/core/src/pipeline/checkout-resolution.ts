import { readdirSync } from 'node:fs';
import { posix } from 'node:path';
import { ts, type ResolutionHost, type ResolutionHostFactory } from 'ts-morph';
import { compareCodePoints } from '../util/index.js';

export type Side = 'base' | 'head';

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
  getOptions: () => ts.CompilerOptions;
}

interface FileFormat {
  implied: ts.ResolutionMode;
  emit: ts.ResolutionMode;
}

interface Request {
  name: string;
  containingFile: string;
  mode: ts.ResolutionMode;
}

export function slashed(path: string): string {
  return path.replace(/\\/g, '/');
}

function canonical(path: string): string {
  return ts.sys.useCaseSensitiveFileNames ? path : path.toLowerCase();
}

/** A key that is equal for two spellings of the same path on this file system. */
export function pathKey(path: string): string {
  return canonical(slashed(path));
}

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

  return rest !== undefined && hasNodeModulesSegment(rest) ? `${withSlash(context.checkout)}${rest}` : path;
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

function isNodeModuleKind(options: ts.CompilerOptions): boolean {
  const kind = options.module;

  return kind !== undefined && kind >= ts.ModuleKind.Node16 && kind <= ts.ModuleKind.NodeNext;
}

function typeField(manifest: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(manifest);

    return typeof parsed === 'object' &&
      parsed !== null &&
      'type' in parsed &&
      typeof parsed.type === 'string'
      ? parsed.type
      : undefined;
  } catch {
    return undefined;
  }
}

function packageType(resolver: Resolver, dir: string): string | undefined {
  const { packageTypes, real, context } = resolver;

  if (!packageTypes.has(dir)) {
    const manifest = real.readFile(`${withSlash(dir)}package.json`);
    const parent = posix.dirname(dir);
    const atTop = parent === dir || !isInsideRoots(parent, context);
    const fromParent = atTop ? undefined : packageType(resolver, parent);

    packageTypes.set(dir, manifest !== undefined ? typeField(manifest) : fromParent);
  }

  return packageTypes.get(dir);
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
  const cached = formats.get(fileName);

  if (cached !== undefined) {
    return cached;
  }

  const cache = checkoutCache.getPackageJsonInfoCache();
  const implied = ts.getImpliedNodeFormatForFile(fileName, cache, real, options);
  const format = {
    implied,
    emit: isNodeModuleKind(options) ? implied : emitFormat(resolver, fileName, implied),
  };

  formats.set(fileName, format);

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

function requireUnlessOverridden(
  file: ts.SourceFile,
  literal: ts.StringLiteralLike,
): ts.ResolutionMode {
  return ts.getModeForUsageLocation(file, literal, {}) ?? ts.ModuleKind.CommonJS;
}

function usageModes(
  file: ts.SourceFile,
  format: FileFormat,
  options: ts.CompilerOptions,
): [string, ts.ResolutionMode][] {
  const nodeKind = isNodeModuleKind(options);
  const commonJs = !nodeKind && format.emit === ts.ModuleKind.CommonJS;
  const standIn: ts.SourceFile = {
    ...file,
    impliedNodeFormat: nodeKind ? format.implied : undefined,
  };
  const seen = new Set<string>();
  const modes: [string, ts.ResolutionMode][] = [];

  for (const literal of moduleReferences(file)) {
    if (!seen.has(literal.text)) {
      const mode = ts.getModeForUsageLocation(standIn, literal, options);

      seen.add(literal.text);
      modes.push([
        literal.text,
        commonJs && mode !== undefined ? requireUnlessOverridden(standIn, literal) : mode,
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
    const mode = reference.resolutionMode ?? format.emit;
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
  const containingFile = `${configDir}/__inferred type names__.ts`;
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

  return names.map((name) =>
    resolveModule(
      resolver,
      { name, containingFile, mode: modes.has(name) ? modes.get(name) : format.emit },
      options,
    ),
  );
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
  const [names, containingFile, , options, containingFileMode] = args;

  return names.map((entry) => {
    const name = typeof entry === 'string' ? entry : entry.fileName;
    const mode =
      typeof entry === 'string' ? containingFileMode : (entry.resolutionMode ?? containingFileMode);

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
  };
}
