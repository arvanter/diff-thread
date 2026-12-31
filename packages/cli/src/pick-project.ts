import { AnalysisAbortedError, type CandidateProject } from '@diffthread/core';
import { listenForKeys, PressedKey } from './key-presses.js';
import { printable } from './printable.js';
import { commandWithProject, type GivenCommand } from './printed-command.js';
import type { TerminalHost, TerminalWindow } from './terminal-host.js';

export interface Question {
  projects: readonly CandidateProject[];
  signal: AbortSignal;
  interrupt: () => void;
}

export interface Asking {
  terminal: TerminalHost;
  stderr: (text: string) => void;
}

const HELP = 'Up and Down move, Enter opens, Esc stops';
const LINES_AROUND_THE_LIST = 3;
const CUT_MARK = '...';
const CLEAR_LINE = '\u001b[2K';
const CLEAR_BELOW = '\u001b[J';

const linesUp = (count: number): string => `\u001b[${String(count)}A\r`;

function filesWord(count: number): string {
  return count === 1 ? 'file' : 'files';
}

function widthOf(character: string): number {
  return (character.codePointAt(0) ?? 0) < 0x80 ? 1 : 2;
}

function fitTo(text: string, columns: number): string {
  let width = 0;
  let fitting = '';

  for (const character of text) {
    width += widthOf(character);

    if (width < columns) {
      fitting += character;
    }
  }

  return width < columns ? text : `${fitting.slice(0, -CUT_MARK.length)}${CUT_MARK}`;
}

function listRows(projects: readonly CandidateProject[], marked: number): string[] {
  const widest = Math.max(...projects.map(({ changedFiles }) => String(changedFiles).length));

  return projects.map(({ project, changedFiles }, index) => {
    const count = `${String(changedFiles).padStart(widest)} ${filesWord(changedFiles).padEnd(5)}`;

    return `${index === marked ? '>' : ' '} ${count}  ${printable(project)}`;
  });
}

function drawing(question: Question, marked: number, { columns }: TerminalWindow): string {
  const { projects } = question;
  const lines = [
    `The changed code is in ${String(projects.length)} projects. Which one to open?`,
    ...listRows(projects, marked),
    HELP,
  ];

  return lines.map((line) => `${CLEAR_LINE}${fitTo(line, columns)}\n`).join('');
}

function moved(marked: number, key: PressedKey, count: number): number {
  switch (key) {
    case PressedKey.up:
      return Math.max(marked - 1, 0);
    case PressedKey.down:
      return Math.min(marked + 1, count - 1);
    case PressedKey.enter:
    case PressedKey.stop:
      return marked;
  }
}

function askInList(
  question: Question,
  { terminal, stderr }: Asking,
  window: TerminalWindow,
): Promise<string> {
  const { projects, signal, interrupt } = question;
  const backToTop = linesUp(projects.length + 2);

  return new Promise((resolve, reject) => {
    let marked = 0;

    const close = (): void => {
      stopListening();
      signal.removeEventListener('abort', onAbort);
    };

    const onAbort = (): void => {
      close();
      reject(new AnalysisAbortedError());
    };

    const onKey = (key: PressedKey): void => {
      const answer = projects[marked];

      if (key === PressedKey.stop) {
        interrupt();
      } else if (key === PressedKey.enter && answer !== undefined) {
        close();
        stderr(`${backToTop}${CLEAR_BELOW}`);
        resolve(answer.project);
      } else {
        marked = moved(marked, key, projects.length);
        stderr(`${backToTop}${drawing(question, marked, window)}`);
      }
    };

    stderr(drawing(question, marked, window));

    const stopListening = listenForKeys(terminal.input, onKey);

    signal.addEventListener('abort', onAbort);
  });
}

function severalProjectsError(projects: readonly CandidateProject[], given: GivenCommand): Error {
  const lines = projects.flatMap(({ project, changedFiles }) => {
    const command = commandWithProject(given, project);
    const count = `${String(changedFiles)} changed ${filesWord(changedFiles)}`;

    return [
      `  ${printable(project)} (${count})`,
      ...(command === undefined ? [] : [`    ${command}`]),
    ];
  });

  return new Error(
    [
      'the changed code is in several projects; say which one to open with --project <path>:',
      ...lines,
    ].join('\n'),
  );
}

export function pickProject(
  question: Question,
  asking: Asking,
  given: GivenCommand,
): Promise<string> {
  const { projects, signal } = question;
  const window = asking.terminal.input.isTTY === true ? asking.terminal.window() : undefined;

  if (signal.aborted) {
    return Promise.reject(new AnalysisAbortedError());
  }

  if (window === undefined || projects.length + LINES_AROUND_THE_LIST > window.rows) {
    return Promise.reject(severalProjectsError(projects, given));
  }

  return askInList(question, asking, window);
}
