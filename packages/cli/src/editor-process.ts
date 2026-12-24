import { existsSync } from 'node:fs';
import path from 'node:path';
import launchEditor from 'launch-editor';
import argumentsFor from 'launch-editor/get-args.js';
import guessEditor from 'launch-editor/guess.js';
import { EditorOutcome, type EditorReport } from './open-in-editor.js';

const TIME_TO_FAIL_MS = 2000;

const TERMINAL_EDITORS = [
  'ed',
  'editor',
  'helix',
  'hx',
  'joe',
  'kak',
  'micro',
  'nano',
  'nvim',
  'pico',
  'sensible-editor',
  'vi',
  'vim',
];

const PROGRAM_AND_WORDS = /^\s*(?:"([^"]+)"|'([^']+)'|(\S+))(.*)$/s;
const NUMBER_AFTER_COLON = /:\d+(:|$)/;

interface Editor {
  program: string;
  /** What stands after the program, as it was written. */
  words: string;
}

const [, , file = '', line = ''] = process.argv;

function send(report: EditorReport): void {
  process.send?.(report, () => {
    process.exit();
  });
}

function editorFrom(command: string): Editor {
  const [, inDouble, inSingle, bare, words = ''] = PROGRAM_AND_WORDS.exec(command) ?? [];
  const isOnlyPath = path.isAbsolute(command) && existsSync(command);

  return isOnlyPath
    ? { program: command, words: '' }
    : { program: inDouble ?? inSingle ?? bare ?? command, words };
}

function needsTerminal({ program }: Editor): boolean {
  return TERMINAL_EDITORS.includes(path.parse(program).name);
}

/** The launcher takes the first editor that runs, also when the reviewer chose another one. */
function chosenEditor(): Editor | undefined {
  const { LAUNCH_EDITOR, VISUAL, EDITOR } = process.env;
  const [guessed] = guessEditor();
  const editors = [guessed, ...(LAUNCH_EDITOR ? [] : [VISUAL, EDITOR])]
    .filter((command) => typeof command === 'string' && command.trim() !== '')
    .map((command) => editorFrom(command ?? ''));

  return editors.find((editor) => !needsTerminal(editor)) ?? editors[0];
}

/** For the launcher, which reads quotes as a shell does. */
function asCommand({ program, words }: Editor): string {
  return `'${program.replaceAll("'", `'"'"'`)}'${words}`;
}

function start(editor: Editor, opened: EditorOutcome): void {
  let report: EditorReport = { outcome: opened };

  const finish = (): void => {
    send(report);
  };

  launchEditor(`${file}:${line}:1`, asCommand(editor), (_file, reason) => {
    report = {
      outcome: EditorOutcome.failed,
      reason: `${editor.program}: ${reason ?? 'it did not start'}`,
    };
  });

  process.once('beforeExit', finish);
  setTimeout(finish, TIME_TO_FAIL_MS).unref();
}

function open(editor: Editor): void {
  const given = argumentsFor(editor.program, file, line, '1');
  const isAlone = given.includes(file);

  if (!isAlone && NUMBER_AFTER_COLON.test(file)) {
    send({
      outcome: EditorOutcome.failed,
      reason: `${editor.program} would take the number after a colon in the name of the file for a line, and open another file`,
    });
  } else {
    start(
      editor,
      isAlone && given.length === 1 ? EditorOutcome.openedWithoutLine : EditorOutcome.opened,
    );
  }
}

console.log = () => undefined;

const editor = chosenEditor();

if (editor === undefined) {
  send({ outcome: EditorOutcome.noEditor });
} else if (needsTerminal(editor)) {
  send({ outcome: EditorOutcome.inTerminal });
} else {
  open(editor);
}
