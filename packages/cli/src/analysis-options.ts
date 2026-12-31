import type { Command } from 'commander';
import { AnalysisAbortedError, type AnalysisStage, type AnalyzeOptions } from '@diffthread/core';
import type { CliDeps } from './cli-deps.js';
import { findComparison } from './find-comparison.js';
import { pickProject } from './pick-project.js';
import { printable } from './printable.js';
import type { GivenCommand } from './printed-command.js';
import type { RunControl } from './run-analysis.js';
import { chosenProjectLine } from './say-choice.js';

export interface AnalysisFlags {
  base?: string;
  head?: string;
  repoId?: string;
  project?: string;
}

export interface AnalysisRequest {
  flags: AnalysisFlags;
  given: GivenCommand;
}

export function addAnalysisFlags(command: Command): Command {
  return command
    .argument(
      '[what]',
      'a branch, or a pull request by its number or address (defaults to the branch that is checked out)',
    )
    .allowExcessArguments(false)
    .option(
      '--base <ref>',
      'base ref; compared from its merge-base with head (defaults to the main branch)',
    )
    .option('--head <ref>', 'head ref (defaults to HEAD; uncommitted changes are not included)')
    .option(
      '--repo-id <id>',
      'repo id in the output (defaults to the origin remote, then the directory name)',
    )
    .option(
      '--project <path>',
      'tsconfig to analyse, relative to the repository root (defaults to the nearest one that holds the changed files)',
    );
}

export function analysisRequest(what: string | undefined, command: Command): AnalysisRequest {
  const options = command.options
    .filter((option) => command.getOptionValueSource(option.attributeName()) === 'cli')
    .map((option) => {
      const value: unknown = command.getOptionValue(option.attributeName());

      return { flag: option.long ?? option.flags, ...(typeof value === 'string' ? { value } : {}) };
    });

  return {
    flags: command.opts<AnalysisFlags>(),
    given: {
      command: command.name(),
      what,
      options: options.filter(({ flag }) => flag !== '--project'),
    },
  };
}

function projectCallbacks(
  { given }: AnalysisRequest,
  deps: CliDeps,
  { signal, interrupt }: RunControl,
): Pick<AnalyzeOptions, 'pickProject' | 'onProject'> {
  let wasAsked = false;

  return {
    pickProject: (projects) => {
      wasAsked = true;

      return pickProject({ projects, signal, interrupt }, deps, given);
    },
    onProject: (chosen) => deps.stderr(chosenProjectLine(chosen, wasAsked)),
  };
}

export async function analysisOptions(
  request: AnalysisRequest,
  deps: CliDeps,
  extra: RunControl & { onStage: ((stage: AnalysisStage) => void) | undefined },
): Promise<AnalyzeOptions> {
  const { flags } = request;
  const comparison = await findComparison(request, deps, extra.signal);

  if (extra.signal.aborted) {
    throw new AnalysisAbortedError();
  }

  return {
    ...comparison,
    ...(flags.repoId !== undefined ? { repoId: flags.repoId } : {}),
    ...(flags.project !== undefined ? { project: flags.project } : {}),
    signal: extra.signal,
    onDiagnostic: (message) => deps.stderr(`diffthread: ${printable(message)}\n`),
    ...projectCallbacks(request, deps, extra),
    ...(extra.onStage !== undefined ? { onStage: extra.onStage } : {}),
  };
}
