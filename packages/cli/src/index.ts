#!/usr/bin/env node
import { Command } from 'commander';
import { analyze, type Walkthrough } from '@diffthread/core';

/**
 * Renders a Walkthrough as readable terminal text: one section per story,
 * in order, plus the mechanical and tests buckets and any unresolved
 * edges. Not yet implemented — stubbed for M1 scaffolding.
 */
function formatAsText(_walkthrough: Walkthrough): string {
  throw new Error('formatAsText: not implemented');
}

const program = new Command();

program
  .name('diffthread')
  .description('Deterministic, guided walkthroughs of code changes')
  .version('0.1.0');

program
  .command('analyze')
  .description('Analyze a TypeScript repo and produce a walkthrough')
  .requiredOption('--base <ref>', 'base ref to diff against')
  .option('--head <ref>', 'head ref (defaults to the working tree)')
  .option('--json', 'output as JSON instead of readable text', false)
  .action(async (opts: { base: string; head?: string; json: boolean }) => {
    const walkthrough = await analyze({
      repoId: 'repo',
      repoRoot: process.cwd(),
      baseRef: opts.base,
      ...(opts.head !== undefined ? { headRef: opts.head } : {}),
    });

    if (opts.json) {
      process.stdout.write(`${JSON.stringify(walkthrough, null, 2)}\n`);
    } else {
      process.stdout.write(`${formatAsText(walkthrough)}\n`);
    }
  });

program.parseAsync(process.argv).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`diffthread: ${message}\n`);
  process.exitCode = 1;
});
