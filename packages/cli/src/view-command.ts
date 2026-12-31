import type { Command } from 'commander';
import type { ReviewPackage } from '@diffthread/core';
import {
  addAnalysisFlags,
  analysisOptions,
  analysisRequest,
  type AnalysisFlags,
  type AnalysisRequest,
} from './analysis-options.js';
import { HandledSignal, type CliDeps, type SignalHost } from './cli-deps.js';
import { filesToOpen } from './files-to-open.js';
import { readPageFiles, withReviewPackage, type PageFiles } from './page-files.js';
import { printable } from './printable.js';
import { progressPrinter } from './progress.js';
import { runAnalysis, type RunControl } from './run-analysis.js';
import { startViewServer, type ViewServer } from './view-server.js';

interface ViewFlags extends AnalysisFlags {
  open: boolean;
}

interface Review {
  page: PageFiles;
  reviewPackage: ReviewPackage;
}

interface StopRequest {
  requested: () => boolean;
  reached: Promise<void>;
  dispose: () => void;
}

const OPENER_NOTE_WINDOW_MS = 10_000;
const STOPPED_EXIT_CODE = 0;

const noOpener = (): boolean => false;

function listenForStop(host: SignalHost): StopRequest {
  let requested = false;
  let reach!: () => void;
  const reached = new Promise<void>((resolve) => {
    reach = resolve;
  });

  const onSignal = (): void => {
    requested = true;
    reach();
  };

  const signals = Object.values(HandledSignal);

  for (const signal of signals) {
    host.on(signal, onSignal);
  }

  return {
    requested: () => requested,
    reached,
    dispose: () => {
      for (const signal of signals) {
        host.off(signal, onSignal);
      }
    },
  };
}

function openInBrowser(url: string, deps: CliDeps, stop: StopRequest): () => boolean {
  const openedAt = deps.now();
  let running = true;

  deps
    .openBrowser(url)
    .finally(() => {
      running = false;
    })
    .catch((error: unknown) => {
      const late = deps.now() - openedAt > OPENER_NOTE_WINDOW_MS;

      if (stop.requested() || late) {
        return;
      }

      const reason = error instanceof Error ? error.message : 'unknown error';

      deps.stderr(
        `diffthread: could not open a browser (${printable(reason)}); open the address above yourself\n`,
      );
    });

  return () => running;
}

async function prepareReview(
  request: AnalysisRequest,
  deps: CliDeps,
  control: RunControl,
): Promise<Review> {
  const page = await readPageFiles(deps.pageFolder);
  const reviewPackage = await deps.buildReviewPackage(
    await analysisOptions(request, deps, {
      ...control,
      onStage: progressPrinter(deps.stderr),
    }),
  );

  return { page, reviewPackage };
}

async function serveUntilStopped(
  { page, reviewPackage }: Review,
  deps: CliDeps,
  { stop, open }: { stop: StopRequest; open: boolean },
): Promise<() => boolean> {
  const repoRoot = deps.repoRoot();
  let server: ViewServer | undefined;

  try {
    server = await startViewServer(withReviewPackage(page, reviewPackage), {
      files: filesToOpen(reviewPackage.sources, () => repoRoot),
      open: deps.openInEditor,
    });

    if (stop.requested()) {
      return noOpener;
    }

    deps.stdout(`${server.url}\n`);
    deps.stderr('diffthread: serving the review page; press Ctrl-C to stop\n');

    const openerRunning = open ? openInBrowser(server.url, deps, stop) : noOpener;

    await stop.reached;

    return openerRunning;
  } finally {
    await server?.stop();
  }
}

export function addViewCommand(program: Command, deps: CliDeps): void {
  const command = program
    .command('view')
    .description(
      'Analyze the diff between a base and head revision and show the review page in a browser, until Ctrl-C',
    );

  addAnalysisFlags(command)
    .option('--no-open', 'only print the address; do not open a browser')
    .action(async (what: string | undefined, flags: ViewFlags, given: Command) => {
      const review = await runAnalysis(deps, async (control) =>
        prepareReview(analysisRequest(what, given), deps, control),
      );

      if (review === undefined) {
        return;
      }

      const stop = listenForStop(deps.signals);
      let openerRunning = noOpener;

      try {
        openerRunning = await serveUntilStopped(review, deps, { stop, open: flags.open });
      } finally {
        stop.dispose();
      }

      if (openerRunning()) {
        deps.signals.exit(STOPPED_EXIT_CODE);
      }
    });
}
