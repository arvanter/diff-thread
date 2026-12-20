import open from 'open';

/** The part of the opener's child process that `openBrowser` reads. */
export interface OpenerProcess {
  readonly exitCode: number | null;
  readonly signalCode: NodeJS.Signals | null;
  once(
    event: 'exit',
    listener: (code: number | null, signal: NodeJS.Signals | null) => void,
  ): unknown;
  once(event: 'error', listener: (error: Error) => void): unknown;
}

export type LaunchOpener = (url: string) => Promise<OpenerProcess>;

const launchWithOpen: LaunchOpener = async (url) => open(url);

function outcome(code: number | null, signal: NodeJS.Signals | null): Error | undefined {
  if (signal !== null) {
    return new Error(`the browser opener was stopped by ${signal}`);
  }

  return code === 0 ? undefined : new Error(`the browser opener exited with code ${String(code)}`);
}

/**
 * Opens `url` in the default browser and resolves once the opener ends with code 0; rejects when
 * it fails to start, exits with another code or is killed.
 */
export async function openBrowser(url: string, launch = launchWithOpen): Promise<void> {
  const opener = await launch(url);

  await new Promise<void>((resolve, reject) => {
    const settle = (code: number | null, signal: NodeJS.Signals | null): void => {
      const error = outcome(code, signal);

      if (error === undefined) {
        resolve();
      } else {
        reject(error);
      }
    };

    if (opener.exitCode !== null || opener.signalCode !== null) {
      settle(opener.exitCode, opener.signalCode);

      return;
    }

    opener.once('exit', settle);
    opener.once('error', reject);
  });
}
