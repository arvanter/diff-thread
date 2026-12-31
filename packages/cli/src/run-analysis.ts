import { AnalysisAbortedError } from '@diffthread/core';
import { HandledSignal, type CliDeps } from './cli-deps.js';

const SIGNAL_EXIT_CODES: Readonly<Record<HandledSignal, number>> = {
  [HandledSignal.interrupt]: 130,
  [HandledSignal.terminate]: 143,
};

export interface RunControl {
  signal: AbortSignal;
  interrupt: () => void;
}

interface SignalHandlers {
  interrupt: () => void;
  received: () => HandledSignal | undefined;
  dispose: () => void;
}

function installSignalHandlers(controller: AbortController, deps: CliDeps): SignalHandlers {
  const { signals: host, stderr } = deps;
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

  const onInt = (): void => handle(HandledSignal.interrupt);
  const onTerm = (): void => handle(HandledSignal.terminate);

  host.on(HandledSignal.interrupt, onInt);
  host.on(HandledSignal.terminate, onTerm);

  return {
    interrupt: onInt,
    received: () => received,
    dispose: () => {
      host.off(HandledSignal.interrupt, onInt);
      host.off(HandledSignal.terminate, onTerm);
    },
  };
}

/** Gives `undefined`, with the exit code set, when Ctrl-C or SIGTERM stopped it. */
export async function runAnalysis<Result>(
  deps: CliDeps,
  analysis: (control: RunControl) => Promise<Result>,
): Promise<Result | undefined> {
  const controller = new AbortController();
  const handlers = installSignalHandlers(controller, deps);

  try {
    const result = await analysis({
      signal: controller.signal,
      interrupt: handlers.interrupt,
    });

    if (controller.signal.aborted) {
      throw new AnalysisAbortedError();
    }

    return result;
  } catch (error) {
    const signal = handlers.received();

    if (error instanceof AnalysisAbortedError && signal !== undefined) {
      deps.setExitCode(SIGNAL_EXIT_CODES[signal]);

      return undefined;
    }

    throw error;
  } finally {
    handlers.dispose();
  }
}
