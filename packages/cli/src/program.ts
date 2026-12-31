import { createRequire } from 'node:module';
import { inspect } from 'node:util';
import { Command, CommanderError } from 'commander';
import type { AnalysisStage } from '@diffthread/core';
import {
  addAnalysisFlags,
  analysisOptions,
  analysisRequest,
  type AnalysisFlags,
} from './analysis-options.js';
import type { CliDeps } from './cli-deps.js';
import { formatAsJson } from './format-json.js';
import { formatAsText } from './format-text.js';
import { printable } from './printable.js';
import { runAnalysis } from './run-analysis.js';
import { addViewCommand } from './view-command.js';

const { version } = createRequire(import.meta.url)('../package.json') as { version: string };

interface AnalyzeFlags extends AnalysisFlags {
  json: boolean;
  timings: boolean;
}

interface StageTimer {
  onStage: (stage: AnalysisStage) => void;
  lines: () => string[];
}

function stageTimer(now: () => number): StageTimer {
  const starts: { stage: AnalysisStage; at: number }[] = [];

  return {
    onStage: (stage) => {
      starts.push({ stage, at: now() });
    },
    lines: () => {
      const end = now();

      return starts.map(({ stage, at }, index) => {
        const next = starts[index + 1]?.at ?? end;

        return `diffthread: timing ${stage} ${String(Math.round(next - at))} ms\n`;
      });
    },
  };
}

function describeValue(value: unknown): string {
  return typeof value === 'string' ? value : inspect(value);
}

export function describeError(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;

  while (current !== undefined && parts.length < 5) {
    parts.push(current instanceof Error ? current.message : describeValue(current));
    current = current instanceof Error ? current.cause : undefined;
  }

  return parts.join(' (caused by: ') + ')'.repeat(parts.length - 1);
}

function addAnalyzeCommand(program: Command, deps: CliDeps): void {
  const command = program
    .command('analyze')
    .description(
      'Analyze the diff between a base and head revision and produce a review walkthrough',
    );

  addAnalysisFlags(command)
    .option('--json', 'output as JSON instead of readable text', false)
    .option('--timings', 'print how long each analysis stage took to stderr', false)
    .action(async (what: string | undefined, flags: AnalyzeFlags, given: Command) => {
      const timer = flags.timings ? stageTimer(deps.now) : undefined;
      const walkthrough = await runAnalysis(deps, async (control) =>
        deps.analyze(
          await analysisOptions(analysisRequest(what, given), deps, {
            ...control,
            onStage: timer?.onStage,
          }),
        ),
      );

      if (walkthrough === undefined) {
        return;
      }

      const output = flags.json ? formatAsJson(walkthrough) : formatAsText(walkthrough);

      for (const line of timer?.lines() ?? []) {
        deps.stderr(line);
      }

      deps.stdout(output);
    });
}

export function createProgram(deps: CliDeps): Command {
  const program = new Command();

  program
    .name('diffthread')
    .description('Deterministic, guided walkthroughs of code changes')
    .version(version)
    .exitOverride();

  addAnalyzeCommand(program, deps);
  addViewCommand(program, deps);

  return program;
}

export async function run(argv: string[], deps: CliDeps): Promise<void> {
  try {
    await createProgram(deps).parseAsync(argv);
  } catch (error) {
    if (error instanceof CommanderError) {
      deps.setExitCode(error.exitCode);

      return;
    }

    deps.stderr(`diffthread: ${describeError(error).split('\n').map(printable).join('\n')}\n`);
    deps.setExitCode(1);
  }
}
