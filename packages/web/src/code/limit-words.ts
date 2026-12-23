import { LeftOutReason, MAX_CONTENT_BYTES } from '@diffthread/core/types';
import type { CodeFile } from '../model/code-files.js';
import { LimitKind, areChangesKnown, type FileLimit } from '../model/file-limits.js';

const BYTES_PER_MB = 1_000_000;

const REASON_WORDS: Readonly<Record<LeftOutReason, string>> = {
  [LeftOutReason.binary]: 'not text',
  [LeftOutReason.tooLarge]: `larger than ${String(MAX_CONTENT_BYTES / BYTES_PER_MB)} MB`,
  [LeftOutReason.notUtf8]: 'not saved as UTF-8',
};

function because(verb: string, reason: LeftOutReason | undefined): string {
  return reason === undefined ? '' : `, because ${verb} ${REASON_WORDS[reason]}`;
}

/** Its lines are not saved in some way: the file is. */
function becauseOfFile(verb: string, reason: LeftOutReason | undefined): string {
  return because(reason === LeftOutReason.notUtf8 ? 'the file is' : verb, reason);
}

function whyChangesAreUnknown({ reason }: FileLimit): string {
  return reason === LeftOutReason.binary
    ? 'the diff of this file has none, as for a file that isn’t text'
    : `the list of them was left out${becauseOfFile('it is', reason)}`;
}

function aboutTexts(limits: readonly FileLimit[]): string[] {
  const old = limits.find(({ kind }) => kind === LimitKind.oldText);
  const now = limits.find(({ kind }) => kind === LimitKind.newText);
  const leftOut = (which: string, { reason }: FileLimit): string =>
    `The ${which}text of this file was left out${because('it is', reason)}.`;

  if (old !== undefined && old.reason === now?.reason) {
    return [leftOut('', old)];
  }

  return [
    ...(old === undefined ? [] : [leftOut('old ', old)]),
    ...(now === undefined ? [] : [leftOut('new ', now)]),
  ];
}

function aboutChanges(limits: readonly FileLimit[], hasLines: boolean): string[] {
  const unknown = limits.find(({ kind }) => kind === LimitKind.changedLines);

  if (unknown === undefined) {
    return limits.some(({ kind }) => kind === LimitKind.mismatch)
      ? ['The old and the new text of this file differ in more lines than the analysis lists.']
      : [];
  }

  return hasLines
    ? [`Which lines changed isn’t known: ${whyChangesAreUnknown(unknown)}.`]
    : [`The lines that changed were left out${becauseOfFile('they are', unknown.reason)}.`];
}

function aboutLines(limits: readonly FileLimit[], hasLines: boolean): string[] {
  const hasOnlyDiff = limits.some(({ kind }) => kind === LimitKind.onlyDiff);

  if (!hasLines) {
    return hasOnlyDiff ? ['No line of this file changed.'] : [];
  }

  if (!areChangesKnown(limits)) {
    return ['A line without a sign can have changed too.'];
  }

  return [
    hasOnlyDiff
      ? 'Only the lines that changed are here, with a few lines around them.'
      : 'The lines that changed are here.',
  ];
}

/** What stands in a text for bytes that are no character. */
const UNREADABLE = '\ufffd';

function aboutCharacters(rows: CodeFile['rows']): string[] {
  return rows.some(({ text }) => text.includes(UNREADABLE))
    ? [
        `The sign ${UNREADABLE} stands for a character that can’t be read, so lines that differ can look the same.`,
      ]
    : [];
}

function aboutLimits(limits: readonly FileLimit[], hasLines: boolean): string[] {
  if (limits.length === 0) {
    return hasLines ? [] : ['This is an empty file.'];
  }

  return [
    ...aboutTexts(limits),
    ...aboutChanges(limits, hasLines),
    ...aboutLines(limits, hasLines),
  ];
}

/** Says what of a file isn't there or can't be read, and why; nothing where that is nothing. */
export function limitWords({ limits, rows }: Pick<CodeFile, 'limits' | 'rows'>): string {
  return [...aboutLimits(limits, rows.length > 0), ...aboutCharacters(rows)].join(' ');
}
