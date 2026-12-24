import { posix } from 'node:path';
import type { ts } from 'ts-morph';
import type { TargetSide } from './edge-targets.js';
import { isScriptFile } from './file-rules.js';

const RUNTIME_PREFIX = /^(?:node|bun):/;

const BUILT_IN_MODULES: ReadonlySet<string> = new Set([
  ...['assert', 'async_hooks', 'buffer', 'child_process', 'cluster', 'console', 'constants'],
  ...['crypto', 'dgram', 'diagnostics_channel', 'dns', 'domain', 'events', 'fs', 'http', 'http2'],
  ...['https', 'inspector', 'module', 'net', 'os', 'path', 'perf_hooks', 'process', 'punycode'],
  ...['querystring', 'readline', 'repl', 'stream', 'string_decoder', 'timers', 'tls'],
  ...['trace_events', 'tty', 'url', 'util', 'v8', 'vm', 'wasi', 'worker_threads', 'zlib'],
]);

const STYLESHEET = /\.(?:css|less|pcss|sass|scss|styl)$/i;

function isOfRuntime(specifier: string): boolean {
  return RUNTIME_PREFIX.test(specifier) || BUILT_IN_MODULES.has(specifier.split('/')[0] ?? '');
}

function namesKindOfFile(start: string, end: string): boolean {
  return (/^[.?]/.test(end) && !isScriptFile(end)) || /[:!]$/.test(start);
}

function isDeclared({ checker }: TargetSide, specifier: string): boolean {
  return checker.getAmbientModules().some(({ name }) => {
    const [start = '', end] = name.slice(1, -1).split('*');

    return end === undefined
      ? specifier === start
      : namesKindOfFile(start, end) && specifier.startsWith(start) && specifier.endsWith(end);
  });
}

function isStored({ files }: TargetSide, path: string): boolean {
  try {
    return files.find(path) !== undefined;
  } catch {
    return false;
  }
}

function isOtherFile(side: TargetSide, file: ts.SourceFile, specifier: string): boolean {
  const from = side.repoPath(file);

  if (from === undefined || !specifier.startsWith('.')) {
    return false;
  }

  const path = posix.normalize(posix.join(posix.dirname(from), specifier));

  return !isScriptFile(path) && isStored(side, path);
}

/** Whether an import that doesn't resolve is of something that can't hold reviewed code. */
export function isWithoutCode(side: TargetSide, file: ts.SourceFile, specifier: string): boolean {
  const path = specifier.replace(/\?.*$/, '');

  return (
    STYLESHEET.test(path) ||
    isOfRuntime(specifier) ||
    isDeclared(side, specifier) ||
    isOtherFile(side, file, path)
  );
}
