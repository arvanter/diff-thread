import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import type { CandidateProject, Walkthrough } from '@diffthread/core';
import { HandledSignal } from '../src/cli-deps.js';
import { terminalWindow } from '../src/terminal-host.js';
import { run } from '../src/program.js';
import { harness } from './helpers/cli-harness.js';
import { EMPTY_WALKTHROUGH } from './helpers/empty-review.js';

const PROJECTS: CandidateProject[] = [
  { project: 'packages/core/tsconfig.json', changedFiles: 20, heldFiles: 20 },
  { project: 'packages/web/tsconfig.json', changedFiles: 1, heldFiles: 3 },
];

const Key = { up: '\u001b[A', down: '\u001b[B', enter: '\r', escape: '\u001b', ctrlC: '\u0003' };

interface Setting {
  projects?: CandidateProject[];
  window?: { columns: number; rows: number } | undefined;
  isTTY?: boolean;
  flags?: string[];
}

function asking({ projects = PROJECTS, isTTY = true, flags = ['82'], ...rest }: Setting = {}) {
  const input = Object.assign(new PassThrough(), { isTTY, setRawMode: vi.fn() });
  const window = 'window' in rest ? rest.window : { columns: 80, rows: 24 };
  const picked: string[] = [];
  let cleanedUp = false;

  const cli = harness(
    async ({ pickProject, onProject, signal }): Promise<Walkthrough> => {
      try {
        const project = (await pickProject?.(projects, signal)) ?? 'not asked';

        picked.push(project);
        onProject?.({ project, changedFiles: 20, otherChangedFiles: 4 });

        return EMPTY_WALKTHROUGH;
      } finally {
        cleanedUp = true;
      }
    },
    [],
    {
      terminal: { input, window: () => window },
      findRevisions: async () =>
        Promise.resolve({
          repoRoot: '/work/my-repo',
          baseRef: 'origin/main',
          headRef: 'pull request #82',
          adapter: { resolveRevisions: vi.fn(), getUnifiedDiff: vi.fn() },
        }),
    },
  );
  const done = run(['node', 'diffthread', 'analyze', ...flags], cli.deps);

  const press = async (...keys: string[]): Promise<void> => {
    await vi.waitFor(() => expect(input.listenerCount('data')).toBe(1));

    for (const key of keys) {
      input.write(key);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  };

  const expectQuiet = (): void => {
    expect(input.listenerCount('data')).toBe(0);
    expect(input.listenerCount('end')).toBe(0);
    expect(input.isPaused()).toBe(true);
    expect(input.setRawMode.mock.calls).toEqual([[true], [false]]);
    expect(cli.listeners()).toBe(0);
  };

  return { cli, done, input, picked, press, expectQuiet, wasCleanedUp: () => cleanedUp };
}

function markedRows(stderr: string): string[] {
  return stderr.split('\n').flatMap((line) => /> (.*)$/.exec(line)?.[1]?.trim() ?? []);
}

describe('the list of projects in a terminal', () => {
  it('shows each project with its number of changed files, the first one marked', async () => {
    const { cli, done, press } = asking();

    await press();

    expect(cli.out.stderr).toMatch(/> 20 files {2}packages\/core\/tsconfig\.json/);
    expect(cli.out.stderr).toMatch(/ {3}1 file {3}packages\/web\/tsconfig\.json/);
    expect(cli.out.stderr).toMatch(/Up.*Down.*Enter.*Esc/);

    await press(Key.enter);
    await done;
  });

  it('opens the first one on Enter, and leaves the terminal as it was', async () => {
    const { cli, done, picked, press, expectQuiet } = asking();

    await press(Key.enter);
    await done;

    expect(picked).toEqual(['packages/core/tsconfig.json']);
    expect(cli.out.exitCode).toBeUndefined();
    expectQuiet();
  });

  it('opens the second one after Down, and shows the option that skips the question', async () => {
    const { cli, done, picked, press } = asking();

    await press(Key.down);
    expect(markedRows(cli.out.stderr).at(-1)).toContain('packages/web/tsconfig.json');
    await press(Key.enter);
    await done;

    expect(picked).toEqual(['packages/web/tsconfig.json']);
    expect(cli.out.stderr).toContain('--project packages/web/tsconfig.json');
  });

  it('stays in the list at both ends', async () => {
    const first = asking();

    await first.press(Key.up, Key.enter);
    await first.done;

    const last = asking();

    await last.press(Key.down, Key.down, Key.down, Key.enter);
    await last.done;

    expect(first.picked).toEqual(['packages/core/tsconfig.json']);
    expect(last.picked).toEqual(['packages/web/tsconfig.json']);
  });

  it.each([
    { how: 'Esc', key: Key.escape },
    { how: 'Ctrl-C', key: Key.ctrlC },
  ])('stops on $how as on a signal: cleaned up, with exit code 130', async ({ key }) => {
    const { cli, done, picked, press, expectQuiet, wasCleanedUp } = asking();

    await press(key);
    await done;

    expect(cli.out.exitCode).toBe(130);
    expect(cli.out.exits).toEqual([]);
    expect(cli.out.stdout).toBe('');
    expect(picked).toEqual([]);
    expect(wasCleanedUp()).toBe(true);
    expectQuiet();
  });

  it('leaves what it says about stopping on the screen', async () => {
    const { cli, done, press } = asking();

    await press(Key.escape);
    await done;

    const said = cli.out.stderr.indexOf('cleaning up');

    expect(said).toBeGreaterThan(-1);
    expect(cli.out.stderr.slice(said)).not.toContain('\u001b');
  });

  it('is closed by a signal from outside', async () => {
    const { cli, done, press, expectQuiet } = asking();

    await press();
    cli.send(HandledSignal.terminate);
    await done;

    expect(cli.out.exitCode).toBe(143);
    expectQuiet();
  });

  it('stops when its input ends', async () => {
    const { cli, done, input, press } = asking();

    await press();
    input.end();
    await done;

    expect(cli.out.exitCode).toBe(130);
    expect(cli.listeners()).toBe(0);
  });

  it('keeps every row inside the window, and lets the terminal follow nothing in a path', async () => {
    const project = `packages/\u001b[2J${'long-'.repeat(30)}/tsconfig.json`;
    const { cli, done, press } = asking({
      projects: [{ project, changedFiles: 2, heldFiles: 2 }, ...PROJECTS],
      window: { columns: 40, rows: 24 },
    });

    await press(Key.down);

    const drawn = cli.out.stderr
      .slice(cli.out.stderr.indexOf('\n') + 1)
      // eslint-disable-next-line no-control-regex -- the control sequences are what drawing the list again takes
      .replace(/\u001b\[\d*[AJK]|\r/g, '')
      .split('\n');

    expect(drawn.filter((line) => line.length >= 40)).toEqual([]);
    expect(cli.out.stderr).toContain('packages/\\x1b[2J');
    expect(cli.out.stderr).not.toContain('\u001b[2J');

    await press(Key.enter);
    await done;
  });
});

describe('where nobody can pick', () => {
  const NOWHERE = [
    { where: 'stdin is no terminal', setting: { isTTY: false } },
    { where: 'there is no window to draw in', setting: { window: undefined } },
    { where: 'the window is too low', setting: { window: { columns: 80, rows: 4 } } },
  ];

  it.each(NOWHERE)(
    'it stops with each project and its full command when $where',
    async ({ setting }) => {
      const { cli, done, input, picked } = asking({ ...setting, flags: ['82', '--json'] });

      await done;

      expect(cli.out.exitCode).toBe(1);
      expect(cli.out.stdout).toBe('');
      expect(picked).toEqual([]);
      expect(cli.out.stderr).toContain(
        [
          '  packages/core/tsconfig.json (20 changed files)',
          '    npx diffthread analyze 82 --json --project packages/core/tsconfig.json',
          '  packages/web/tsconfig.json (1 changed file)',
          '    npx diffthread analyze 82 --json --project packages/web/tsconfig.json',
          '',
        ].join('\n'),
      );
      expect(input.setRawMode).not.toHaveBeenCalled();
      expect(input.listenerCount('data')).toBe(0);
    },
  );

  it('prints only the escaped path of a project that is not safe to paste', async () => {
    const project = 'a$(x)\nb/tsconfig.json';
    const { cli, done } = asking({
      isTTY: false,
      projects: [{ project, changedFiles: 1, heldFiles: 1 }, ...PROJECTS],
    });

    await done;

    expect(cli.out.stderr).toContain(
      '  a$(x)\\nb/tsconfig.json (1 changed file)\n  packages/core/tsconfig.json',
    );
    expect(cli.out.stderr).toContain('--project <path>');
  });
});

describe('the window to draw in', () => {
  const stream = { isTTY: true, columns: 80, rows: 24 };

  it('is that of a terminal', () => {
    expect(terminalWindow(stream, {})).toEqual({ columns: 80, rows: 24 });
  });

  it('is not there without a terminal, in a dumb one, or without a size', () => {
    expect(terminalWindow({ ...stream, isTTY: false }, {})).toBeUndefined();
    expect(terminalWindow(stream, { TERM: 'dumb' })).toBeUndefined();
    expect(terminalWindow({ ...stream, columns: 0 }, {})).toBeUndefined();
  });
});
