import { OnDisk, type FileOnDisk, type FileToOpen, type FilesToOpen } from './files-to-open.js';
import { EditorOutcome, type EditorPlace } from './open-in-editor.js';

export const EditorAnswer = {
  ...OnDisk,
  ...EditorOutcome,
  /** The editor opened a file that differs from the reviewed one. */
  openedOther: 'opened-other',
  /** An editor is being started already. */
  busy: 'busy',
} as const;

export type EditorAnswer = (typeof EditorAnswer)[keyof typeof EditorAnswer];

type OpenAnswer = Exclude<EditorAnswer, typeof OnDisk.same | typeof OnDisk.differs>;

export interface PageEditor {
  files: FilesToOpen;
  open: (place: EditorPlace) => Promise<EditorOutcome>;
}

interface FileAndLine {
  file: FileToOpen;
  line: number;
}

const ALL_FILES = 'editor';
const ONE_FILE = 'editor/';
const NUMBER_AND_LINE = /^(0|[1-9]\d{0,6})\/([1-9]\d{0,6})$/;

export function isForAllFiles(name: string | undefined): boolean {
  return name === ALL_FILES;
}

export function isForOneFile(name: string | undefined): name is string {
  return name?.startsWith(ONE_FILE) ?? false;
}

/** Reads `editor/{number}/{line}`; empty when there is no such file or line. */
export function fileAndLine(name: string, files: FilesToOpen): FileAndLine | undefined {
  const [, number, line] = NUMBER_AND_LINE.exec(name.slice(ONE_FILE.length)) ?? [];
  const file = files[Number(number)];

  return file === undefined || Number(line) > file.lineCount
    ? undefined
    : { file, line: Number(line) };
}

async function lookAt(file: FileToOpen): Promise<FileOnDisk> {
  try {
    return await file.onDisk();
  } catch {
    return { state: OnDisk.missing };
  }
}

/** File by file, so that never more than one is in memory. */
export async function lookAtAll(
  files: FilesToOpen,
  isLeft: () => boolean,
): Promise<(OnDisk | null)[]> {
  const found: (OnDisk | null)[] = [];

  for (const file of files) {
    if (isLeft()) {
      break;
    }

    found.push(file === undefined ? null : (await lookAt(file)).state);
  }

  return found;
}

async function openAt(place: EditorPlace, editor: PageEditor): Promise<EditorOutcome> {
  try {
    return await editor.open(place);
  } catch {
    return EditorOutcome.failed;
  }
}

async function openOne({ file, line }: FileAndLine, editor: PageEditor): Promise<OpenAnswer> {
  const found = await lookAt(file);

  if (!('path' in found)) {
    return found.state;
  }

  const outcome = await openAt({ path: found.path, line }, editor);

  return outcome === EditorOutcome.opened && found.state === OnDisk.differs
    ? EditorAnswer.openedOther
    : outcome;
}

export type OpenFile = (asked: FileAndLine) => Promise<OpenAnswer>;

/** Each editor that starts takes processes of its own, so there is one at a time. */
export function oneAtATime(editor: PageEditor): OpenFile {
  let isBusy = false;

  return async (asked) => {
    if (isBusy) {
      return EditorAnswer.busy;
    }

    isBusy = true;

    try {
      return await openOne(asked, editor);
    } finally {
      isBusy = false;
    }
  };
}
