import { spawn, type ChildProcess } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EditorOutcome,
  editorProcessFor,
  openInEditor,
  type StartEditor,
} from '../src/open-in-editor.js';
import {
  standInEditor,
  writeFailing,
  writeStandIn,
  type StandIn,
} from './helpers/stand-in-editor.js';

const SCRIPT = path.resolve(import.meta.dirname, '../dist/editor-process.js');
const LINE = 5;
const IS_WINDOWS = process.platform === 'win32';

/** Windows allows no quote, colon or line break in a name. */
const HARD_NAMES = IS_WINDOWS
  ? ["it's & echo.ts", '(a) [b] ^c,;=.ts', '$HOME `x` !y!.ts', 'ö 🙂.ts']
  : [
      'a "quoted" \'name\'.ts',
      '$(touch ran) `touch ran` & touch ran; #.ts',
      '100%PATH%.ts',
      'line.ts:12',
      'two\nlines.ts',
      '-r.ts',
      'ö 🙂.ts',
    ];

let folder: string;
let repo: string;
let noPrograms: string;
let editor: StandIn;

beforeAll(async () => {
  folder = await realpath(await mkdtemp(path.join(os.tmpdir(), 'diffthread-editor-')));
  repo = path.join(folder, 'repo');
  noPrograms = path.join(folder, 'no-programs');
  await mkdir(repo);
  await mkdir(noPrograms);
});

beforeEach(async () => {
  editor = await standInEditor(folder);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await rm(folder, { recursive: true, force: true, maxRetries: 5 });
});

async function fileCalled(name: string): Promise<string> {
  const file = path.join(repo, name);

  await writeFile(file, '\n'.repeat(LINE));

  return file;
}

interface Run {
  outcome: EditorOutcome;
  stdout: string;
  stderr: string;
}

/** The output of the process that starts the editor is taken over, to see that it has none. */
async function open(file: string, env: NodeJS.ProcessEnv): Promise<Run> {
  const run = { stdout: '', stderr: '' };

  const say = (text: string): void => {
    run.stderr += text;
  };

  const start: StartEditor = (args, options): ChildProcess => {
    const child = spawn(process.execPath, args, {
      cwd: repo,
      ...options,
      env: { ...options.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });

    child.stdout?.on('data', (chunk: Buffer) => {
      run.stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      say(chunk.toString());
    });

    return child;
  };

  const outcome = await openInEditor({ path: file, line: LINE }, { script: SCRIPT, start }, say);

  return { ...run, outcome };
}

/** As if no editor runs. Without `ComSpec`, Windows looks for its shell in the `PATH`, which has no programs here. */
function onlyChosenBy(chosen: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return {
    LAUNCH_EDITOR: '',
    VISUAL: '',
    EDITOR: '',
    ComSpec: process.env.ComSpec,
    [Object.keys(process.env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH']: noPrograms,
    ...chosen,
  };
}

interface Command {
  said: string;
  /** As Ctrl-C does it in a terminal: for every process that the command started too. */
  stop: () => Promise<void>;
}

/** Runs a command that opens a file and then goes on, as `diffthread view` does. */
async function commandThatOpens(file: string, env: NodeJS.ProcessEnv): Promise<Command> {
  const program = path.join(folder, 'command.mjs');
  const source = pathToFileURL(path.resolve(SCRIPT, '../open-in-editor.js')).href;

  await writeFile(
    program,
    `import { editorProcessFor, openInEditor } from ${JSON.stringify(source)};
     setInterval(() => undefined, 1000);
     const editor = editorProcessFor(${JSON.stringify(repo)});
     process.stdout.write(await openInEditor(${JSON.stringify({ path: file, line: LINE })}, editor));`,
  );

  const child = spawn(process.execPath, [program], {
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'inherit'],
    detached: !IS_WINDOWS,
  });
  const exit = new Promise<void>((resolve) => {
    child.once('exit', () => {
      resolve();
    });
  });
  const said = await new Promise<string>((resolve) => {
    child.stdout.once('data', (chunk: Buffer) => {
      resolve(chunk.toString());
    });
  });

  return {
    said,
    stop: async () => {
      if (IS_WINDOWS || child.pid === undefined) {
        child.kill();
      } else {
        process.kill(-child.pid, 'SIGINT');
      }

      await exit;
    },
  };
}

describe('open in editor', { timeout: 60_000 }, () => {
  it('gives the editor the file and the line, whatever is in the name', async () => {
    for (const name of ['plain.ts', ...HARD_NAMES]) {
      const file = await fileCalled(name);
      const { outcome } = await open(file, { LAUNCH_EDITOR: editor.command });

      await editor.hasStarted();
      expect({ outcome, given: await editor.given() }).toEqual({
        outcome: EditorOutcome.opened,
        given: [file, String(LINE), '1'],
      });
    }

    await expect(readFile(path.join(repo, 'ran'))).rejects.toThrow('ENOENT');
  });

  it('opens nothing on Windows for a name with a percent sign, which its shell could read', async () => {
    for (const name of ['100%PATH%.ts', 'a & %PATH% & b.ts']) {
      const file = await fileCalled(name);
      const { outcome, stderr } = await open(file, { LAUNCH_EDITOR: editor.command });

      if (!IS_WINDOWS) {
        await editor.hasStarted();
      }

      expect({ outcome, given: await editor.given(), hasReason: stderr !== '' }).toEqual(
        IS_WINDOWS
          ? { outcome: EditorOutcome.failed, given: undefined, hasReason: true }
          : { outcome: EditorOutcome.opened, given: [file, String(LINE), '1'], hasReason: false },
      );
    }
  });

  it('starts an editor whose own path has a space or a quote', async () => {
    const file = await fileCalled('plain.ts');

    for (const name of ['with space', "it's"]) {
      const own = path.join(folder, name);

      await mkdir(own);

      const { command, given, hasStarted } = await writeStandIn(own, 'my-editor');
      const { outcome } = await open(file, { LAUNCH_EDITOR: command });

      await hasStarted();

      expect({ name, outcome, given: await given() }).toEqual({
        name,
        outcome: EditorOutcome.opened,
        given: [file, String(LINE), '1'],
      });
    }
  });

  it('gives an editor that reads the line after the name only a name that it reads right', async () => {
    const own = await mkdtemp(path.join(folder, 'joined-'));
    const code = await writeStandIn(own, 'code');
    const plain = await fileCalled('plain.ts');

    expect((await open(plain, { LAUNCH_EDITOR: code.command })).outcome).toBe(EditorOutcome.opened);
    await code.hasStarted();
    expect(await code.given()).toEqual(['-r', '-g', `${plain}:${String(LINE)}:1`]);

    for (const name of IS_WINDOWS ? [] : ['line.ts:12', 'a:5:b.ts']) {
      const { outcome, stderr } = await open(await fileCalled(name), {
        LAUNCH_EDITOR: code.command,
      });

      expect({ name, outcome, given: await code.given() }).toEqual({
        name,
        outcome: EditorOutcome.failed,
        given: undefined,
      });
      expect(stderr).toContain('would take the number after a colon');
    }
  });

  it('says when an editor that it does not know gets no line', async () => {
    const file = await fileCalled('plain.ts');
    const { outcome } = await open(file, {
      ...onlyChosenBy({ EDITOR: editor.command }),
    });

    await editor.hasStarted();

    expect({ outcome, given: await editor.given() }).toEqual({
      outcome: EditorOutcome.openedWithoutLine,
      given: [file],
    });
  });

  it('starts an editor with the words that stand after it, in quotes or not', async () => {
    const file = await fileCalled('plain.ts');

    for (const command of [`${editor.command} --wait`, `"${editor.command}" --wait`]) {
      for (const name of ['LAUNCH_EDITOR', 'VISUAL', 'EDITOR']) {
        const { outcome } = await open(file, onlyChosenBy({ [name]: command }));

        expect({ name, isFailed: outcome === EditorOutcome.failed }).toEqual({
          name,
          isFailed: false,
        });
        await editor.hasStarted();
        expect((await editor.given())?.slice(0, 2)).toEqual(['--wait', file]);
      }
    }
  });

  it('goes by the next one chosen when the first needs a terminal', async () => {
    const running = await mkdtemp(path.join(folder, 'running-'));
    const file = await fileCalled('plain.ts');

    await writeFile(path.join(running, 'ps'), '#!/bin/sh\necho nvim\n', { mode: 0o755 });

    for (const chosen of [
      { VISUAL: editor.command },
      { VISUAL: 'vim', EDITOR: editor.command },
      { VISUAL: 'vim -u other', EDITOR: editor.command },
    ]) {
      const { outcome } = await open(file, {
        ...onlyChosenBy(chosen),
        PATH: running,
      });

      await editor.hasStarted();

      expect({ chosen, outcome, given: await editor.given() }).toEqual({
        chosen,
        outcome: EditorOutcome.openedWithoutLine,
        given: [file],
      });
    }

    const explicit = await open(
      file,
      onlyChosenBy({ LAUNCH_EDITOR: 'vim', VISUAL: editor.command }),
    );

    expect(explicit.outcome).toBe(EditorOutcome.inTerminal);

    const { outcome } = await open(file, onlyChosenBy({ VISUAL: 'vim', EDITOR: 'nano -w' }));

    expect(outcome).toBe(EditorOutcome.inTerminal);
  });

  it('counts an editor that stays open as opened', async () => {
    const file = await fileCalled('plain.ts');
    const opening = open(file, { LAUNCH_EDITOR: editor.command, STAND_IN_STAYS: 'yes' });

    await editor.hasStarted();

    const started = performance.now();
    const { outcome } = await opening;

    expect(outcome).toBe(EditorOutcome.opened);
    expect(performance.now() - started).toBeLessThan(6000);
    expect(await editor.hasEnded()).toBe(false);
    await editor.leave();
  });

  it('says that there is no editor when none is chosen and none is found', async () => {
    const { outcome, stdout } = await open(await fileCalled('plain.ts'), {
      ...onlyChosenBy({}),
    });

    expect({ outcome, stdout }).toEqual({ outcome: EditorOutcome.noEditor, stdout: '' });
  });

  it.each([
    { what: 'is not there', command: async () => Promise.resolve('no-such-editor') },
    { what: 'ends with an error', command: async () => writeFailing(folder) },
  ])('says why on the error output only when the editor $what', async ({ command }) => {
    const file = await fileCalled(IS_WINDOWS ? 'plain.ts' : 'red \u001b[31m.ts');
    const { outcome, stdout, stderr } = await open(file, {
      LAUNCH_EDITOR: await command(),
    });

    expect({ outcome, stdout }).toEqual({ outcome: EditorOutcome.failed, stdout: '' });
    expect(stderr).toMatch(/^diffthread: could not open the editor: .+\n$/);
    expect(stderr).not.toContain('\u001b');
  });

  it('does not run a program of the reviewed repository that has the name of the editor', async () => {
    const planted = await writeStandIn(repo, 'planted-editor');
    const { outcome } = await open(await fileCalled('plain.ts'), {
      LAUNCH_EDITOR: 'planted-editor',
    });

    expect({ outcome, given: await planted.given() }).toEqual({
      outcome: EditorOutcome.failed,
      given: undefined,
    });
  });

  it('does not look for the editor in a folder of the repository that is in the PATH', async () => {
    const file = await fileCalled('plain.ts');
    const inRepo = path.join(repo, 'node_modules', '.bin');
    const linked = path.join(folder, 'linked');
    const outside = path.join(folder, 'outside');

    await mkdir(inRepo, { recursive: true });
    await mkdir(outside);
    await symlink(inRepo, linked, 'junction');

    const planted = await writeStandIn(inRepo, 'my-editor');
    const own = await writeStandIn(outside, 'my-editor');

    vi.stubEnv('LAUNCH_EDITOR', 'my-editor');

    for (const first of [inRepo, linked, repo, path.relative(process.cwd(), inRepo), '']) {
      vi.stubEnv('PATH', [first, outside, process.env.PATH].join(path.delimiter));

      const { script, start } = editorProcessFor(repo);
      const outcome = await openInEditor({ path: file, line: LINE }, { script: SCRIPT, start });

      expect({ first, script: path.basename(script), outcome }).toEqual({
        first,
        script: 'editor-process.js',
        outcome: EditorOutcome.opened,
      });
      await own.hasStarted();
      expect(await planted.given()).toBeUndefined();
      expect(await own.given()).toEqual([file, String(LINE), '1']);
    }
  });

  it('does not start an editor that needs a terminal', async () => {
    const file = await fileCalled('plain.ts');

    for (const name of ['vim', 'nvim', 'nano']) {
      const inTerminal = await writeStandIn(await mkdtemp(path.join(folder, 'terminal-')), name);
      const { outcome } = await open(file, { LAUNCH_EDITOR: inTerminal.command });

      expect({ name, outcome, given: await inTerminal.given() }).toEqual({
        name,
        outcome: EditorOutcome.inTerminal,
        given: undefined,
      });
    }
  });

  it('leaves the editor open when the command is stopped with Ctrl-C', async () => {
    const command = await commandThatOpens(await fileCalled('plain.ts'), {
      LAUNCH_EDITOR: editor.command,
      STAND_IN_STAYS: 'yes',
    });

    expect(command.said).toBe(EditorOutcome.opened);
    expect(await editor.hasEnded()).toBe(false);

    await command.stop();
    expect(await editor.hasEnded()).toBe(false);
    await editor.leave();
    await vi.waitFor(async () => expect(await editor.hasEnded()).toBe(true), 8000);
  });

  it('writes out control characters in the reason', async () => {
    const script = path.join(folder, 'red.mjs');
    const said: string[] = [];

    await writeFile(
      script,
      `process.send({ outcome: '${EditorOutcome.failed}', reason: '\\u001b[31mno' }, () => process.exit());`,
    );
    await openInEditor(
      { path: await fileCalled('plain.ts'), line: LINE },
      { script, start: (args, options) => spawn(process.execPath, args, options) },
      (text) => {
        said.push(text);
      },
    );

    expect(said).toEqual(['diffthread: could not open the editor: \\x1b[31mno\n']);
  });

  it('does not keep the command running until the editor has answered', async () => {
    const script = path.join(folder, 'slow.mjs');
    const ended = path.join(folder, 'slow-ended');
    const program = path.join(folder, 'short.mjs');
    const source = pathToFileURL(path.resolve(SCRIPT, '../open-in-editor.js')).href;

    await writeFile(
      script,
      `import { writeFileSync } from 'node:fs';
       process.on('disconnect', () => process.exit());
       setTimeout(() => { writeFileSync(${JSON.stringify(ended)}, ''); process.exit(); }, 3000);`,
    );
    await writeFile(
      program,
      `import { spawn } from 'node:child_process';
       import { openInEditor } from ${JSON.stringify(source)};
       const start = (args, options) => spawn(process.execPath, args, options);
       void openInEditor({ path: 'a.ts', line: 1 }, { script: ${JSON.stringify(script)}, start });`,
    );

    const command = spawn(process.execPath, [program], { stdio: 'inherit' });

    expect(await new Promise((resolve) => command.once('exit', resolve))).toBe(0);
    await expect(readFile(ended)).rejects.toThrow('ENOENT');
  });

  it('fails when the process itself cannot start or is stopped', async () => {
    const file = await fileCalled('plain.ts');
    const place = { path: file, line: LINE };
    const missing: StartEditor = (args, options) => spawn('no-such-program', args, options);

    const stopped: StartEditor = (args, options) => {
      const child = spawn(process.execPath, args, options);

      child.kill('SIGKILL');

      return child;
    };

    const said: string[] = [];
    const say = vi.spyOn(process.stderr, 'write').mockImplementation((text) => {
      said.push(String(text));

      return true;
    });

    for (const start of [missing, stopped]) {
      expect(await openInEditor(place, { script: SCRIPT, start })).toBe(EditorOutcome.failed);
    }

    say.mockRestore();

    expect(said).toEqual([
      'diffthread: could not open the editor: spawn no-such-program ENOENT\n',
      'diffthread: could not open the editor: the process that starts it has stopped\n',
    ]);
  });
});
