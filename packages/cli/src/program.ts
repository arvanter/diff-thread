import { inspect } from 'node:util';
import { Command, CommanderError } from 'commander';
import {
  AnalysisAbortedError,
  type AnalysisStage,
  type analyze,
  type AnalyzeOptions,
  type VcsAdapter,
  type Walkthrough,
} from '@diffthread/core';
import { formatAsJson } from './format-json.js';
import { formatAsText } from './format-text.js';

export const SIGNAL_EXIT_CODES = { SIGINT: 130, SIGTERM: 143 } as const;
export type HandledSignal = keyof typeof SIGNAL_EXIT_CODES;

export interface SignalHost {
  on: (signal: HandledSignal, listener: () => void) => void;
  off: (signal: HandledSignal, listener: () => void) => void;
  exit: (code: number) => void;
}

export interface CliDeps {
  analyze: typeof analyze;
  vcs: VcsAdapter;
  cwd: () => string;
  /** A monotonic clock in milliseconds, read only for `--timings`. */
  now: () => number;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  signals: SignalHost;
  setExitCode: (code: number) => void;
}

interface AnalyzeFlags {
  base: string;
  head?: string;
  repoId?: string;
  project?: string;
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

function analyzeOptions(
  opts: AnalyzeFlags,
  deps: CliDeps,
  extra: { signal: AbortSignal; timer: StageTimer | undefined },
): AnalyzeOptions {
  return {
    vcs: deps.vcs,
    repoRoot: deps.cwd(),
    baseRef: opts.base,
    ...(opts.head !== undefined ? { headRef: opts.head } : {}),
    ...(opts.repoId !== undefined ? { repoId: opts.repoId } : {}),
    ...(opts.project !== undefined ? { project: opts.project } : {}),
    signal: extra.signal,
    onDiagnostic: (message) => deps.stderr(`diffthread: ${message}\n`),
    ...(extra.timer !== undefined ? { onStage: extra.timer.onStage } : {}),
  };
}

function installSignalHandlers(
  controller: AbortController,
  host: SignalHost,
  stderr: (text: string) => void,
): { received: () => HandledSignal | undefined; dispose: () => void } {
  let received: HandledSignal | undefined;

  const handle = (signal: HandledSignal): void => {
    if (received !== undefined) {
      host.exit(SIGNAL_EXIT_CODES[signal]);

      return;
    }

    received = signal;
    stderr(`diffthread: ${signal} received, cleaning up (send it again to exit immediately)\n`);
    controller.abort();
  };

  const onInt = (): void => handle('SIGINT');
  const onTerm = (): void => handle('SIGTERM');

  host.on('SIGINT', onInt);
  host.on('SIGTERM', onTerm);

  return {
    received: () => received,
    dispose: () => {
      host.off('SIGINT', onInt);
      host.off('SIGTERM', onTerm);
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

export function createProgram(deps: CliDeps): Command {
  const program = new Command();

  program
    .name('diffthread')
    .description('Deterministic, guided walkthroughs of code changes')
    .version('0.1.0')
    .exitOverride();

  program
    .command('analyze')
    .description(
      'Analyze the diff between a base and head revision and produce a review walkthrough',
    )
    .requiredOption('--base <ref>', 'base ref; compared from its merge-base with head')
    .option('--head <ref>', 'head ref (defaults to HEAD; uncommitted changes are not included)')
    .option(
      '--repo-id <id>',
      'repo id in the output (defaults to the origin remote, then the directory name)',
    )
    .option(
      '--project <path>',
      'tsconfig to analyse, relative to the repository root (defaults to tsconfig.json)',
    )
    .option('--json', 'output as JSON instead of readable text', false)
    .option('--timings', 'print how long each analysis stage took to stderr', false)
    .action(async (opts: AnalyzeFlags) => {
      const controller = new AbortController();
      const handlers = installSignalHandlers(controller, deps.signals, deps.stderr);
      const timer = opts.timings ? stageTimer(deps.now) : undefined;

      let walkthrough: Walkthrough;

      try {
        walkthrough = await deps.analyze(
          analyzeOptions(opts, deps, { signal: controller.signal, timer }),
        );

        if (controller.signal.aborted) {
          throw new AnalysisAbortedError();
        }
      } catch (error) {
        const signal = handlers.received();

        if (error instanceof AnalysisAbortedError && signal !== undefined) {
          deps.setExitCode(SIGNAL_EXIT_CODES[signal]);

          return;
        }

        throw error;
      } finally {
        handlers.dispose();
      }

      const output = opts.json ? formatAsJson(walkthrough) : formatAsText(walkthrough);

      for (const line of timer?.lines() ?? []) {
        deps.stderr(line);
      }

      deps.stdout(output);
    });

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

    deps.stderr(`diffthread: ${describeError(error)}\n`);
    deps.setExitCode(1);
  }
}
