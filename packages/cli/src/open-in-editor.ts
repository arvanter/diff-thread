import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { printable } from './printable.js';
import { programsOutside } from './programs-outside.js';

export const EditorOutcome = {
  opened: 'opened',
  /** The editor isn't one that can be given a line. */
  openedWithoutLine: 'opened-without-line',
  noEditor: 'no-editor',
  /** The editor that was found needs a terminal of its own. */
  inTerminal: 'in-terminal',
  failed: 'failed',
} as const;

export type EditorOutcome = (typeof EditorOutcome)[keyof typeof EditorOutcome];

/** What the process that starts the editor says before it ends. */
export interface EditorReport {
  outcome: EditorOutcome;
  /** Why it failed, in the words of the system. */
  reason?: string;
}

export interface EditorPlace {
  /** The absolute path of a file. */
  path: string;
  line: number;
}

export type StartEditor = (args: string[], options: SpawnOptions) => ChildProcess;

interface EditorProcess {
  script: string;
  start: StartEditor;
}

export function editorProcessFor(repoRoot: string): EditorProcess {
  return {
    script: fileURLToPath(new URL('editor-process.js', import.meta.url)),
    start: (args, options) =>
      spawn(process.execPath, args, { ...options, env: programsOutside(repoRoot, process.env) }),
  };
}

function sayOnErrorOutput(text: string): void {
  process.stderr.write(text);
}

/**
 * Elsewhere, Ctrl-C in the terminal of the command would stop the editor too. On Windows, a program in
 * the current folder, here the reviewed repository, would go before those in the `PATH`.
 */
function apart(script: string): SpawnOptions {
  return process.platform === 'win32' ? { cwd: path.dirname(script) } : { detached: true };
}

async function reportOf(child: ChildProcess): Promise<EditorReport> {
  return new Promise((resolve) => {
    const fail = (reason: string): void => {
      resolve({ outcome: EditorOutcome.failed, reason });
    };

    child.once('message', (report) => {
      resolve(report as EditorReport);
    });
    child.once('disconnect', () => {
      fail('the process that starts it has stopped');
    });
    child.once('error', ({ message }) => {
      fail(message);
    });
    child.unref();
    child.channel?.unref();
  });
}

export async function openInEditor(
  place: EditorPlace,
  { script, start }: EditorProcess,
  say = sayOnErrorOutput,
): Promise<EditorOutcome> {
  const child = start([script, place.path, String(place.line)], {
    ...apart(script),
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  const { outcome, reason } = await reportOf(child);

  if (reason !== undefined) {
    say(`diffthread: could not open the editor: ${printable(reason)}\n`);
  }

  return outcome;
}
