import type { Command } from 'commander';
import type { AnalysisStage, AnalyzeOptions } from '@diffthread/core';
import type { CliDeps } from './cli-deps.js';

export interface AnalysisFlags {
  base: string;
  head?: string;
  repoId?: string;
  project?: string;
}

export function addAnalysisFlags(command: Command): Command {
  return command
    .requiredOption('--base <ref>', 'base ref; compared from its merge-base with head')
    .option('--head <ref>', 'head ref (defaults to HEAD; uncommitted changes are not included)')
    .option(
      '--repo-id <id>',
      'repo id in the output (defaults to the origin remote, then the directory name)',
    )
    .option(
      '--project <path>',
      'tsconfig to analyse, relative to the repository root (defaults to tsconfig.json)',
    );
}

export function analysisOptions(
  flags: AnalysisFlags,
  deps: CliDeps,
  extra: { signal: AbortSignal; onStage: ((stage: AnalysisStage) => void) | undefined },
): AnalyzeOptions {
  return {
    vcs: deps.vcs,
    repoRoot: deps.cwd(),
    baseRef: flags.base,
    ...(flags.head !== undefined ? { headRef: flags.head } : {}),
    ...(flags.repoId !== undefined ? { repoId: flags.repoId } : {}),
    ...(flags.project !== undefined ? { project: flags.project } : {}),
    signal: extra.signal,
    onDiagnostic: (message) => deps.stderr(`diffthread: ${message}\n`),
    ...(extra.onStage !== undefined ? { onStage: extra.onStage } : {}),
  };
}
