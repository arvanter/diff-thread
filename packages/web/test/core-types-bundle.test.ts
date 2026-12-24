import path from 'node:path';
import { build, normalizePath, type Rolldown } from 'vite';
import { describe, expect, it } from 'vitest';

const PAGE = path.resolve(import.meta.dirname, 'helpers/page-with-core-types.ts');
const CORE_TYPES = normalizePath(path.resolve(import.meta.dirname, '../../core/dist/types'));
const BUNDLER_RUNTIME = /^\0(?:rolldown|vite)\//;

async function bundled(entry: string): Promise<Rolldown.OutputChunk[]> {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    root: path.dirname(entry),
    build: { write: false, minify: false, rolldownOptions: { input: entry } },
  });

  return [output]
    .flat()
    .flatMap((result) => ('output' in result ? result.output : []))
    .filter((file) => file.type === 'chunk');
}

describe('core’s types in the browser', () => {
  it('bundle on their own: everything `@diffthread/core/types` holds, and nothing from ts-morph or Node', async () => {
    const chunks = await bundled(PAGE);
    const modules = chunks
      .flatMap((chunk) => chunk.moduleIds)
      .filter((id) => !BUNDLER_RUNTIME.test(id))
      .map(normalizePath);

    expect(modules).toContain(`${CORE_TYPES}/symbol.js`);
    expect(modules).toContain(`${CORE_TYPES}/left-out-reason.js`);
    expect(
      modules.filter((id) => id !== normalizePath(PAGE) && !id.startsWith(`${CORE_TYPES}/`)),
    ).toEqual([]);
    expect(chunks.flatMap((chunk) => [...chunk.imports, ...chunk.dynamicImports])).toEqual([]);
  }, 120_000);
});
