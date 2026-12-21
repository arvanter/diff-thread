import { ts, type Project } from 'ts-morph';
import { compareCodePoints } from '../util/index.js';
import {
  isRelative,
  moduleReferences,
  type GapKind,
  type ResolutionGap,
} from './checkout-resolution.js';
import { Side } from '../types/index.js';

const LISTED_PACKAGES = 5;

const INSTALL_FIXES: ReadonlySet<GapKind> = new Set([
  'not-installed',
  'outside-root',
  'type-package',
]);

export function packageNameOf(specifier: string): string {
  return specifier
    .split('/')
    .slice(0, specifier.startsWith('@') ? 2 : 1)
    .join('/');
}

function importOf(specifier: string): string {
  return isRelative(specifier)
    ? `import \`${specifier}\``
    : `package import \`${packageNameOf(specifier)}\``;
}

const DESCRIBE: Record<GapKind, (gap: ResolutionGap) => string> = {
  'not-installed': ({ specifier }) =>
    specifier.startsWith('node:')
      ? `Node built-in \`${packageNameOf(specifier)}\` did not resolve from the checkout (is @types/node installed?)`
      : `${importOf(specifier)} did not resolve from the checkout`,
  'outside-node-modules': ({ specifier }) =>
    `${importOf(specifier)} resolves to source outside node_modules; not analysed`,
  'outside-root': ({ specifier }) =>
    `${importOf(specifier)} resolves outside the repository; not analysed`,
  alias: ({ specifier }) => `path alias \`${specifier}\` did not resolve inside the repository`,
  subpath: ({ specifier }) => `subpath import \`${specifier}\` did not resolve`,
  'type-package': ({ specifier }) =>
    `type package \`${packageNameOf(specifier)}\` did not resolve from the checkout`,
};

function isPatternModule(symbol: ts.Symbol): boolean {
  return (symbol.declarations ?? []).some(
    (declaration) =>
      ts.isModuleDeclaration(declaration) &&
      ts.isStringLiteral(declaration.name) &&
      declaration.name.text.includes('*'),
  );
}

function resolvesThroughChecker(gap: ResolutionGap, project: Project): boolean {
  const program = project.getProgram().compilerObject;
  const file = program.getSourceFile(gap.containingFile);
  const literal =
    file === undefined
      ? undefined
      : moduleReferences(file).find((reference) => reference.text === gap.specifier);
  const symbol =
    literal === undefined
      ? undefined
      : project.getTypeChecker().compilerObject.getSymbolAtLocation(literal);

  if (symbol === undefined) {
    return false;
  }

  return !INSTALL_FIXES.has(gap.kind) || !isPatternModule(symbol);
}

export function realGaps(gaps: readonly ResolutionGap[], project: Project): ResolutionGap[] {
  return gaps.filter((gap) => !resolvesThroughChecker(gap, project));
}

export function installablePackages(gaps: readonly ResolutionGap[]): string[] {
  const names = gaps
    .filter((gap) => INSTALL_FIXES.has(gap.kind))
    .map((gap) => (isRelative(gap.specifier) ? gap.specifier : packageNameOf(gap.specifier)));

  return [...new Set(names)].sort(compareCodePoints);
}

export function notInstalledError(packages: readonly string[]): Error {
  const listed = packages.slice(0, LISTED_PACKAGES).map((name) => `\`${name}\``);
  const more = packages.length - listed.length;
  const suffix = more > 0 ? ` and ${String(more)} more` : '';

  return new Error(
    "dependencies are not installed in your checkout: run your package manager's install, " +
      `then try again (unresolved: ${listed.join(', ')}${suffix})`,
  );
}

export function describeGap(gap: ResolutionGap): string {
  return DESCRIBE[gap.kind](gap);
}

function sidesLabel(inBase: boolean, inHead: boolean): string {
  if (inBase && inHead) {
    return `${Side.base} and ${Side.head}`;
  }

  return inBase ? Side.base : Side.head;
}

export function sideWarnings(base: readonly string[], head: readonly string[]): string[] {
  const inBase = new Set(base);
  const inHead = new Set(head);

  return [...new Set([...base, ...head])]
    .sort(compareCodePoints)
    .map((text) => `${text} (${sidesLabel(inBase.has(text), inHead.has(text))})`);
}
