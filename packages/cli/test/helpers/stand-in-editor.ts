import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

export interface StandIn {
  /** For `LAUNCH_EDITOR`. */
  command: string;
  /** What it was started with since the last time this was asked, or `undefined`. */
  given: () => Promise<string[] | undefined>;
  /** Waits until it has written down what it was given. */
  hasStarted: () => Promise<void>;
  /** Ends one that stays. */
  leave: () => Promise<void>;
  hasEnded: () => Promise<boolean>;
}

const POLL_MS = 25;
const PATIENCE_MS = 30_000;

/** Writes down what it is given. With `STAND_IN_STAYS` it ends when it is told to. */
const PROGRAM = `
import { existsSync, renameSync, writeFileSync } from 'node:fs';

const at = (name) => new URL(name, import.meta.url);

writeFileSync(at('given.part'), JSON.stringify(process.argv.slice(2)));
renameSync(at('given.part'), at('given.json'));

const end = () => {
  writeFileSync(at('ended'), '');
  process.exit();
};

if (process.env.STAND_IN_STAYS === undefined) {
  end();
}

setTimeout(end, ${String(2 * PATIENCE_MS)});
setInterval(() => existsSync(at('leave')) && end(), ${String(POLL_MS)});
`;

async function writeCommand(folder: string, name: string, starts: Starts): Promise<string> {
  const isWindows = process.platform === 'win32';
  const command = path.join(folder, isWindows ? `${name}.cmd` : name);

  await writeFile(command, isWindows ? `@${starts.windows}\r\n` : `#!/bin/sh\n${starts.posix}\n`, {
    mode: 0o755,
  });

  return command;
}

interface Starts {
  windows: string;
  posix: string;
}

/** An editor that ends at once with an error. */
export async function writeFailing(folder: string): Promise<string> {
  return writeCommand(folder, 'failing-editor', { windows: 'exit /b 3', posix: 'exit 3' });
}

/** An editor for a test, called `name` in `folder`. */
export async function writeStandIn(folder: string, name: string): Promise<StandIn> {
  const own = await mkdtemp(path.join(folder, 'editor-'));
  const program = path.join(own, 'editor.mjs');
  const record = path.join(own, 'given.json');
  const command = await writeCommand(folder, name, {
    windows: `"${process.execPath}" "${program}" %*`,
    posix: `exec "${process.execPath}" "${program}" "$@"`,
  });

  await writeFile(program, PROGRAM);

  return {
    command,
    hasStarted: async () => {
      const deadline = performance.now() + PATIENCE_MS;

      while (!(await readdir(own)).includes('given.json')) {
        if (performance.now() > deadline) {
          throw new Error(`${name} did not start`);
        }

        await wait(POLL_MS);
      }
    },
    leave: async () => writeFile(path.join(own, 'leave'), ''),
    hasEnded: async () => (await readdir(own)).includes('ended'),
    given: async () => {
      try {
        const given = JSON.parse(await readFile(record, 'utf8')) as string[];

        await rm(record);

        return given;
      } catch {
        return undefined;
      }
    },
  };
}

export async function standInEditor(folder: string): Promise<StandIn> {
  return writeStandIn(await mkdtemp(path.join(folder, 'stand-in-')), 'stand-in-editor');
}
