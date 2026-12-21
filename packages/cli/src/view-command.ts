import type { Command } from 'commander';
import { HandledSignal, type CliDeps, type SignalHost } from './cli-deps.js';
import { readPageFiles } from './page-files.js';
import { startViewServer, type ViewServer } from './view-server.js';

interface ViewFlags {
  open: boolean;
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
        `diffthread: could not open a browser (${reason}); open the address above yourself\n`,
      );
    });

  return () => running;
}

async function serveUntilStopped(
  opts: ViewFlags,
  deps: CliDeps,
  stop: StopRequest,
): Promise<() => boolean> {
  let server: ViewServer | undefined;

  try {
    const files = await readPageFiles(deps.pageFolder);

    if (stop.requested()) {
      return noOpener;
    }

    server = await startViewServer(files);

    if (stop.requested()) {
      return noOpener;
    }

    deps.stdout(`${server.url}\n`);
    deps.stderr('diffthread: serving the review page; press Ctrl-C to stop\n');

    const openerRunning = opts.open ? openInBrowser(server.url, deps, stop) : noOpener;

    await stop.reached;

    return openerRunning;
  } finally {
    await server?.stop();
  }
}

export function addViewCommand(program: Command, deps: CliDeps): void {
  program
    .command('view')
    .description('Serve the review page from this machine and open it in a browser, until Ctrl-C')
    .option('--no-open', 'only print the address; do not open a browser')
    .action(async (opts: ViewFlags) => {
      const stop = listenForStop(deps.signals);
      let openerRunning = noOpener;

      try {
        openerRunning = await serveUntilStopped(opts, deps, stop);
      } finally {
        stop.dispose();
      }

      if (openerRunning()) {
        deps.signals.exit(STOPPED_EXIT_CODE);
      }
    });
}
