import { MechanicalReason } from '../types/index.js';

export const FileRule = {
  lockfile: MechanicalReason.lockfile,
  generated: MechanicalReason.generated,
  config: MechanicalReason.config,
  test: 'test',
} as const;

export type FileRule = (typeof FileRule)[keyof typeof FileRule];

interface PathParts {
  name: string;
  folders: readonly string[];
}

const SCRIPT_FILE = /\.(?:[mc]?tsx?|[mc]?jsx?)$/i;

const LOCKFILE_NAMES: ReadonlySet<string> = new Set([
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lock',
  'bun.lockb',
  'deno.lock',
]);

const GENERATED_NAMES: readonly RegExp[] = [
  /\.(?:generated|gen)\./,
  /\.min\.(?:js|css)$/,
  /\.map$/,
  /(?:_pb\.(?:ts|js)|\.pb\.ts)$/,
  /\.g(?:\.i)?\.cs$/,
  /\.Designer\.cs$/,
  /ModelSnapshot\.cs$/,
];

const GENERATED_FOLDERS: ReadonlySet<string> = new Set(['generated', '__generated__']);

const SERVICE_REFERENCE_FOLDERS: ReadonlySet<string> = new Set([
  'Service References',
  'Connected Services',
]);

const CONFIG_NAMES: ReadonlySet<string> = new Set([
  'package.json',
  '.editorconfig',
  'angular.json',
  'nx.json',
  'pnpm-workspace.yaml',
]);

const CONFIG_PATTERNS: readonly RegExp[] = [
  /^[tj]sconfig.*\.json$/,
  /^\.[\w-]+rc(?:\.(?:json|[cm]?js|ya?ml))?$/,
];

const TOOL_CONFIG = /^([\w-]+)\.(?:[\w-]+\.)*config\.(?:[cm]?[jt]s|json)$/;

const CONFIG_TOOLS: ReadonlySet<string> = new Set([
  'astro',
  'babel',
  'commitlint',
  'cypress',
  'esbuild',
  'eslint',
  'jest',
  'karma',
  'lint-staged',
  'metro',
  'next',
  'nuxt',
  'playwright',
  'postcss',
  'prettier',
  'renovate',
  'rollup',
  'stylelint',
  'svelte',
  'tailwind',
  'tsup',
  'vite',
  'vitest',
  'vue',
  'webpack',
]);

function isToolConfig(name: string): boolean {
  const tool = TOOL_CONFIG.exec(name)?.[1];

  return tool !== undefined && CONFIG_TOOLS.has(tool);
}

const TEST_NAME = /(?:\.(?:test|spec|cy)|\.[\w-]*-spec|_test)\.[^.]+$/;

const TEST_FOLDERS: ReadonlySet<string> = new Set(['__tests__', '__snapshots__', '__mocks__']);

const TEST_PROJECT_WORDS: ReadonlySet<string> = new Set([
  'test',
  'tests',
  'spec',
  'e2e',
  'jest',
  'vitest',
  'karma',
  'cypress',
]);

const TEST_PROJECT_FOLDER = /^(?:tests?|__tests__|e2e|cypress|.*-e2e)$/;

function partsOf(path: string): PathParts {
  const segments = path.split('/');

  return { name: segments.at(-1) ?? '', folders: segments.slice(0, -1) };
}

function inFolder(parts: PathParts, folders: ReadonlySet<string>): boolean {
  return parts.folders.some((folder) => folders.has(folder));
}

function isLockfile({ name }: PathParts): boolean {
  return LOCKFILE_NAMES.has(name);
}

function isGenerated(parts: PathParts): boolean {
  return (
    GENERATED_NAMES.some((pattern) => pattern.test(parts.name)) ||
    inFolder(parts, GENERATED_FOLDERS) ||
    (parts.name === 'Reference.cs' && inFolder(parts, SERVICE_REFERENCE_FOLDERS))
  );
}

function isConfig({ name }: PathParts): boolean {
  return (
    CONFIG_NAMES.has(name) ||
    CONFIG_PATTERNS.some((pattern) => pattern.test(name)) ||
    isToolConfig(name)
  );
}

function isTest(parts: PathParts): boolean {
  return (
    (isScriptFile(parts.name) && TEST_NAME.test(parts.name)) ||
    inFolder(parts, TEST_FOLDERS) ||
    parts.name.endsWith('.snap')
  );
}

const RULES: readonly [FileRule, (parts: PathParts) => boolean][] = [
  [FileRule.lockfile, isLockfile],
  [FileRule.generated, isGenerated],
  [FileRule.config, isConfig],
  [FileRule.test, isTest],
];

export function isScriptFile(path: string): boolean {
  return SCRIPT_FILE.test(path);
}

export function wholeFileRule(path: string): FileRule | undefined {
  const parts = partsOf(path);

  return RULES.find(([, matches]) => matches(parts))?.[0];
}

export function isTestFile(path: string): boolean {
  return wholeFileRule(path) === FileRule.test;
}

function wordsOf(name: string): string[] {
  return name.toLowerCase().split(/[^a-z0-9]+/);
}

export function isBaseConfig(path: string): boolean {
  return wordsOf(partsOf(path).name).includes('base');
}

export function isTestProject(path: string): boolean {
  const { name, folders } = partsOf(path);

  return (
    wordsOf(name).some((word) => TEST_PROJECT_WORDS.has(word)) ||
    folders.some((folder) => TEST_PROJECT_FOLDER.test(folder))
  );
}
