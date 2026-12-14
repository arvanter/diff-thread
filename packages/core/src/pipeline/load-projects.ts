import { existsSync, readdirSync, statSync } from 'node:fs';
import { isAbsolute, join, posix, relative } from 'node:path';
import { Project, ts } from 'ts-morph';
import type { ResolvedRevisions } from '../types/index.js';
import {
  compareCodePoints,
  errorCode,
  findWithExactCase,
  slashed,
  UNKNOWN_ERROR,
} from '../util/index.js';
import {
  createCheckoutResolution,
  isInsideRoots,
  isRelative,
  toCheckout,
  type SideContext,
} from './checkout-resolution.js';
import { Side } from './side.js';
import { loadInChunks } from './load-in-chunks.js';
import {
  describeGap,
  installablePackages,
  notInstalledError,
  packageNameOf,
  realGaps,
  sideWarnings,
} from './unresolved-imports.js';

export interface LoadProjectsOptions {
  revisions: Pick<ResolvedRevisions, 'repoRoot' | 'basePath' | 'headPath'>;
  /** Repo-relative path of the tsconfig to load in both checkouts. Defaults to `tsconfig.json`. */
  project?: string;
  signal?: AbortSignal;
}

export interface LoadedSide {
  project: Project;
  /** The side's checkout root: absolute, forward slashes. */
  root: string;
  /**
   * The program's own source files: inside the checkout, not under
   * `node_modules`, not lib files. Repo-relative, forward slashes, sorted by
   * code point. Use this, not `Project.getSourceFiles()`, which also holds
   * dependency declarations.
   */
  projectFiles: string[];
  /** The file the loader resolved `specifier`, imported from `containingFile` (a program file name), to, typed or not; `undefined` when it resolved to none. */
  resolvedImport: (containingFile: string, specifier: string) => string | undefined;
  /** The file `specifier`, imported from `file` (any file of this checkout, in the program or not), resolves to by the loader's own resolution. Records no gap and leaves `resolvedImport` unchanged. */
  resolveModule: (file: ts.SourceFile, specifier: string) => string | undefined;
}

export interface LoadedProjects {
  /** The tsconfig loaded, repo-relative with forward slashes. */
  project: string;
  base: LoadedSide;
  head: LoadedSide;
  /** Package imports that did not resolve or were not analysed, sorted by code point. */
  warnings: string[];
}

interface SideLoad {
  loaded: LoadedSide;
  gaps: string[];
}

const DEFAULT_PROJECT = 'tsconfig.json';

const FILE_NOT_FOUND = 6053;

const NO_INPUTS = 18003;

const CHUNK_SIZE = 50;

function normaliseProjectPath(given: string | undefined): string {
  const raw = given ?? DEFAULT_PROJECT;
  const slashedRaw = slashed(raw);
  const normalised = posix.normalize(slashedRaw);
  const escapes = normalised === '..' || normalised.startsWith('../');
  const absolute = slashedRaw.startsWith('/') || /^[a-zA-Z]:/.test(slashedRaw);

  if (slashedRaw === '' || normalised === '.' || escapes || absolute) {
    throw new Error(`the tsconfig path must be relative to the repository root, got "${raw}"`);
  }

  return normalised;
}

function findProject(root: string, project: string, side: Side): string | undefined {
  try {
    return findWithExactCase(root, project, (dir) => readdirSync(dir));
  } catch (error) {
    throw new Error(
      `${project} could not be read in ${side} (${errorCode(error) ?? UNKNOWN_ERROR})`,
    );
  }
}

function assertProjectExists(root: string, project: string, side: Side): void {
  const found = findProject(root, project, side);

  if (found !== undefined) {
    if (statSync(join(root, found)).isDirectory()) {
      throw new Error(`${project} is a directory in ${side}: pass the tsconfig file itself`);
    }

    return;
  }

  const hint =
    project === DEFAULT_PROJECT
      ? ' (pass --project <path> to choose a tsconfig elsewhere in the repository)'
      : '';

  throw new Error(`${project} not found in ${side}${hint}`);
}

function projectFilesOf(project: Project, root: string): string[] {
  const files: string[] = [];

  for (const sourceFile of project.getProgram().compilerObject.getSourceFiles()) {
    const path = slashed(relative(root, sourceFile.fileName));
    const outside = path.startsWith('../') || isAbsolute(path);

    if (!outside && !path.split('/').includes('node_modules')) {
      files.push(path);
    }
  }

  return files.sort(compareCodePoints);
}

function lexicalAncestors(project: string): string[] {
  const dirs: string[] = [];
  let dir = posix.dirname(project);

  while (dir !== '.') {
    dirs.push(dir);
    dir = posix.dirname(dir);
  }

  dirs.push('.');

  return dirs;
}

function hasInstalledEntries(dir: string): boolean {
  try {
    return readdirSync(dir).some((entry) => !entry.startsWith('.'));
  } catch {
    return false;
  }
}

function hasNodeModules(context: SideContext): boolean {
  return lexicalAncestors(context.project).some((dir) =>
    hasInstalledEntries(posix.join(context.checkout, dir, 'node_modules')),
  );
}

function messageOf(diagnostic: ts.Diagnostic): string {
  return ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replacePath(message: string, path: string, replacement: string): string {
  const flags = ts.sys.useCaseSensitiveFileNames ? 'g' : 'gi';
  const pattern = `${escapeRegExp(path.replace(/\/$/, '')).replace(/\//g, '[\\\\/]')}[\\\\/]`;

  return message.replace(new RegExp(pattern, flags), replacement);
}

function withoutRoots(message: string, context: SideContext): string {
  const replaced = [context.root, context.checkout].reduce(
    (result, root) => replacePath(result, root, ''),
    message,
  );

  return replacePath(replaced, posix.dirname(context.root), '<outside the repository>/');
}

function missingExtendsPackages(errors: readonly ts.Diagnostic[]): string[] {
  const names = new Set<string>();

  for (const error of errors) {
    const specifier = /^File '(.+)' not found\.$/.exec(messageOf(error))?.[1];

    if (error.code === FILE_NOT_FOUND && specifier !== undefined && !isRelative(specifier)) {
      names.add(packageNameOf(specifier));
    }
  }

  return [...names].sort(compareCodePoints);
}

function extendsError(packages: readonly string[], context: SideContext): Error {
  if (!hasNodeModules(context)) {
    return notInstalledError(packages);
  }

  const one = packages.length === 1;
  const names = packages.map((name) => `\`${name}\``).join(', ');

  return new Error(
    `${context.project}: extends ${one ? 'package' : 'packages'} ${names} ` +
      `${one ? 'is' : 'are'} not installed in your checkout`,
  );
}

function configError(errors: readonly ts.Diagnostic[], context: SideContext): Error {
  const messages = errors.map((error) => withoutRoots(messageOf(error), context));
  const detail = messages.length > 0 ? `: ${messages.join('; ')}` : '';

  return new Error(`${context.project} could not be read in ${context.side}${detail}`);
}

function checkParsed(parsed: ts.ParsedCommandLine, context: SideContext): void {
  if ((parsed.projectReferences?.length ?? 0) > 0) {
    throw new Error(
      `${context.project}: project references are not supported; ` +
        'pass --project <path> with a tsconfig that lists its source files',
    );
  }

  const errors = parsed.errors.filter((error) => error.category === ts.DiagnosticCategory.Error);
  const missing = missingExtendsPackages(errors);

  if (missing.length > 0) {
    throw extendsError(missing, context);
  }

  if (errors.some((error) => error.code === NO_INPUTS)) {
    throw new Error(
      `${context.project} has no input files in ${context.side}: its files and include match nothing`,
    );
  }

  if (errors.length > 0) {
    throw configError(errors, context);
  }
}

function parseConfigHost(context: SideContext, fatal: ts.Diagnostic[]): ts.ParseConfigFileHost {
  const inside = (path: string): boolean => isInsideRoots(path, context);

  return {
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
    getCurrentDirectory: () => context.root,
    fileExists: (path) => inside(path) && ts.sys.fileExists(toCheckout(path, context)),
    readFile: (path) => (inside(path) ? ts.sys.readFile(toCheckout(path, context)) : undefined),
    readDirectory: (...args) => (inside(args[0]) ? ts.sys.readDirectory(...args) : []),
    onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
      fatal.push(diagnostic);
    },
  };
}

function parseConfig(context: SideContext): ts.ParsedCommandLine {
  const fatal: ts.Diagnostic[] = [];
  const parsed = ts.getParsedCommandLineOfConfigFile(
    `${context.root}/${context.project}`,
    {},
    parseConfigHost(context, fatal),
  );

  if (parsed === undefined) {
    throw configError(fatal, context);
  }

  checkParsed(parsed, context);

  return parsed;
}

function typeRootsFor(options: ts.CompilerOptions, context: SideContext): string[] {
  if (options.typeRoots !== undefined) {
    return options.typeRoots.map((path) => toCheckout(path, context));
  }

  return lexicalAncestors(context.project)
    .map((dir) => posix.join(context.checkout, dir, 'node_modules/@types'))
    .filter((path) => existsSync(path));
}

async function loadSide(context: SideContext, signal?: AbortSignal): Promise<SideLoad> {
  const parsed = parseConfig(context);
  const resolution = createCheckoutResolution(context);
  const project = new Project({
    compilerOptions: { ...parsed.options, typeRoots: typeRootsFor(parsed.options, context) },
    resolutionHost: resolution.factory,
  });
  const walk = {
    seeds: [...parsed.fileNames, ...resolution.typeSeeds()],
    dependenciesOf: resolution.dependenciesOf,
  };

  await loadInChunks(project, walk, {
    chunkSize: CHUNK_SIZE,
    ...(signal !== undefined ? { signal } : {}),
  });
  project.getProgram().compilerObject.getTypeChecker();

  const gaps = realGaps(resolution.gaps, project);
  const installable = installablePackages(gaps);

  if (installable.length > 0 && !hasNodeModules(context)) {
    throw notInstalledError(installable);
  }

  return {
    loaded: {
      project,
      root: context.root,
      projectFiles: projectFilesOf(project, context.root),
      resolvedImport: resolution.resolvedImport,
      resolveModule: resolution.resolveFrom,
    },
    gaps: gaps.map(describeGap),
  };
}

/**
 * Loads the base and head Projects from the same tsconfig, resolving package
 * imports from the user's checkout. Rejects with a readable message when the
 * tsconfig is missing or unusable, or when dependencies are not installed,
 * and with the signal's reason once `signal` is aborted.
 */
export async function loadProjects(options: LoadProjectsOptions): Promise<LoadedProjects> {
  const { signal } = options;

  signal?.throwIfAborted();

  const project = normaliseProjectPath(options.project);
  const { repoRoot, basePath, headPath } = options.revisions;
  const checkout = slashed(repoRoot);

  assertProjectExists(basePath, project, Side.base);
  assertProjectExists(headPath, project, Side.head);

  const base = await loadSide(
    { side: Side.base, project, root: slashed(basePath), checkout },
    signal,
  );

  signal?.throwIfAborted();

  const head = await loadSide(
    { side: Side.head, project, root: slashed(headPath), checkout },
    signal,
  );

  return {
    project,
    base: base.loaded,
    head: head.loaded,
    warnings: sideWarnings(base.gaps, head.gaps),
  };
}
