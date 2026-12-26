import type { JSX } from 'react';
import { NoTarget, type EditorTarget } from '../model/editor-target.js';
import { FileState, OpenAnswer } from '../host/review-host.js';
import { SourceText } from '../text/source-text.js';

/** Why there is nothing that the editor can open. */
export type WhyOff = NoTarget | typeof FileState.missing | typeof FileState.outside;

export const WHY_OFF: Readonly<Record<WhyOff, string>> = {
  [NoTarget.removed]: 'The new version doesn’t have this code, so there is nothing to open.',
  [NoTarget.noText]: 'The review doesn’t hold the text of this file, so DiffThread can’t open it.',
  [FileState.missing]:
    'This file is not in your copy of the repository any more, or it can’t be read. Load the page again to look for it again.',
  [FileState.outside]:
    'This file is a link that leads out of the repository, so DiffThread doesn’t open it.',
};

/** What there is to say after the button was pressed. */
export const EditorNews = {
  ...OpenAnswer,
  asking: 'asking',
  noAnswer: 'no-answer',
  refused: 'refused',
} as const;

export type EditorNews = (typeof EditorNews)[keyof typeof EditorNews];

const HowToChoose = (): JSX.Element => (
  <>
    To choose one, stop <code>diffthread view</code>, set the variable <code>LAUNCH_EDITOR</code> to
    one command without arguments, such as <code>code</code>, and start it again.
  </>
);

const Asked = ({ filePath, line }: EditorTarget): JSX.Element => (
  <>
    Your editor was asked to open <SourceText>{filePath}</SourceText> at line {String(line)}.
  </>
);

type Words = (target: EditorTarget) => JSX.Element;

const cannotOpen =
  (why: WhyOff): Words =>
  () => <>{WHY_OFF[why]}</>;

const NEWS_WORDS: Readonly<Record<EditorNews, Words>> = {
  [EditorNews.asking]: () => <>Asking your editor to open it…</>,
  [EditorNews.opened]: (target) => <Asked {...target} />,
  [EditorNews.openedOther]: (target) => (
    <>
      <Asked {...target} /> Your copy of the file is not the code that is reviewed here, so the line
      may be off.
    </>
  ),
  [EditorNews.openedWithoutLine]: ({ filePath, line }) => (
    <>
      Your editor was asked to open <SourceText>{filePath}</SourceText>, but DiffThread doesn’t know
      how to give this editor a line. Look for line {String(line)}, or near it if your copy of the
      file is not the code that is reviewed here.
    </>
  ),
  [EditorNews.missing]: cannotOpen(FileState.missing),
  [EditorNews.outside]: cannotOpen(FileState.outside),
  [EditorNews.noEditor]: () => (
    <>
      No editor was found. <HowToChoose />
    </>
  ),
  [EditorNews.inTerminal]: () => (
    <>
      The editor that was found runs in a terminal, so it can’t be opened from here. <HowToChoose />
    </>
  ),
  [EditorNews.failed]: () => (
    <>
      The editor didn’t start. The terminal where DiffThread runs says why. <HowToChoose />
    </>
  ),
  [EditorNews.busy]: () => <>DiffThread is still starting your editor. Try again in a moment.</>,
  [EditorNews.refused]: () => (
    <>
      DiffThread didn’t accept this. If <code>diffthread view</code> was started again, use the
      address that it gave then.
    </>
  ),
  [EditorNews.noAnswer]: () => (
    <>
      DiffThread doesn’t answer. The <code>diffthread view</code> command has probably stopped.
    </>
  ),
};

interface NewsWordsProps {
  news: EditorNews;
  target: EditorTarget;
}

export const NewsWords = ({ news, target }: NewsWordsProps): JSX.Element =>
  NEWS_WORDS[news](target);
