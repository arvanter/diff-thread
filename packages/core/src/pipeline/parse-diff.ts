import { parsePatch, type ParsedDiff } from 'diff';
import { FileDiffStatus, type DiffHunk, type FileDiff } from '../types/index.js';
import { compareCodePoints } from '../util/index.js';

export interface ParseDiffOptions {
  repoId: string;
  /** Text from `VcsAdapter.getUnifiedDiff`. */
  rawDiff: string;
}

/** The diff text breaks the `VcsAdapter.getUnifiedDiff` contract. `line` is 1-based. */
export class DiffParseError extends Error {
  readonly filePath: string | undefined;
  readonly line: number;

  constructor(message: string, line: number, filePath?: string) {
    const location =
      filePath === undefined ? `line ${String(line)}` : `${filePath}:${String(line)}`;

    super(printable(`${location}: ${message}`));
    this.name = 'DiffParseError';
    this.line = line;
    this.filePath = filePath;
  }
}

const MESSAGE_LIMIT = 300;

function printable(text: string): string {
  const escaped = JSON.stringify(text)
    .slice(1, -1)
    .replace(
      /[\u007f-\u009f\u2028\u2029]/g,
      (char) => `\\u${(char.codePointAt(0) ?? 0).toString(16).padStart(4, '0')}`,
    );
  const codePoints = Array.from(escaped);

  return codePoints.length > MESSAGE_LIMIT
    ? `${codePoints.slice(0, MESSAGE_LIMIT).join('')}…`
    : escaped;
}

const SECTION_START = 'diff --git ';

interface Context {
  repoId: string;
  firstLine: number;
  filePath: string | undefined;
}

interface HunkContext extends Context {
  filePath: string;
  status: FileDiffStatus;
}

interface PathPair {
  oldPath: string;
  newPath: string;
}

/**
 * Parses git-style extended unified diff text into one `FileDiff` per
 * section, sorted by path (the new path, or the old path for a deleted
 * file) by code point. Throws `DiffParseError` on anything outside the
 * `VcsAdapter.getUnifiedDiff` contract rather than dropping it.
 */
export function parseDiff(options: ParseDiffOptions): FileDiff[] {
  const parsed = splitSections(options.rawDiff)
    .map((section) => ({ file: parseSection(section, options.repoId), line: section.firstLine }))
    .sort((a, b) => compareFiles(a.file, b.file));

  parsed.forEach((entry, index) => {
    const previous = parsed[index - 1];

    if (previous !== undefined && compareFiles(previous.file, entry.file) === 0) {
      const path = pathKey(entry.file);

      throw new DiffParseError(
        `'${path}' appears more than once`,
        Math.max(previous.line, entry.line),
        path,
      );
    }
  });

  return parsed.map((entry) => entry.file);
}

interface Section {
  lines: string[];
  firstLine: number;
}

function splitSections(rawDiff: string): Section[] {
  const lines = rawDiff.split('\n');
  const sections: Section[] = [];

  if (lines.at(-1) === '') {
    lines.pop();
  }

  lines.forEach((line, index) => {
    const current = sections.at(-1);

    if (line.startsWith(SECTION_START) && line.endsWith('\r')) {
      throw new DiffParseError('the diff has CRLF line endings; expected LF', index + 1);
    }

    if (line.startsWith(SECTION_START)) {
      sections.push({ lines: [line], firstLine: index + 1 });
    } else if (current !== undefined) {
      current.lines.push(line);
    } else if (line !== '') {
      throw new DiffParseError(`expected 'diff --git', found '${line}'`, index + 1);
    }
  });

  return sections;
}

function parseSection(section: Section, repoId: string): FileDiff {
  const gitPaths = parseGitLine(section.lines[0]?.slice(SECTION_START.length) ?? '');
  const context: Context = {
    repoId,
    firstLine: section.firstLine,
    filePath: gitPaths?.newPath ?? errorContextPath(section.lines),
  };
  const header = parseHeader(section.lines, context);
  const status = statusOf(header, context);
  const body = header.bodyStart === undefined ? [] : section.lines.slice(header.bodyStart);
  const bodyPaths = parseBodyPaths(body, header.bodyStart ?? 0, context);
  const paths = resolvePaths(status, [header, bodyPaths, gitPaths], context);

  assertPathsAgree(paths, [bodyPaths, gitPaths], context);
  assertDevNullMatchesStatus(status, bodyPaths, context);

  const filePath = status === FileDiffStatus.deleted ? paths.oldPath : paths.newPath;
  const hunkContext: HunkContext = { ...context, filePath, status };
  const hunks = body.length === 0 ? [] : parseHunks(body, header.bodyStart ?? 0, hunkContext);

  return { repoId, ...paths, status, binary: header.binary, hunks };
}

const ERROR_CONTEXT_PREFIXES = ['rename to ', 'copy to ', '+++ b/'];

function errorContextPath(lines: string[]): string | undefined {
  for (const prefix of ERROR_CONTEXT_PREFIXES) {
    const line = lines.find((candidate) => candidate.startsWith(prefix));

    if (line !== undefined) {
      return readPath(line.slice(prefix.length));
    }
  }

  return undefined;
}

function fail(message: string, index: number, context: Context): never {
  throw new DiffParseError(message, context.firstLine + index, context.filePath);
}

interface Header {
  added: boolean;
  deleted: boolean;
  binary: boolean;
  renameFrom: string | undefined;
  renameTo: string | undefined;
  bodyStart: number | undefined;
}

function parseHeader(lines: string[], context: Context): Header {
  const header: Header = {
    added: false,
    deleted: false,
    binary: false,
    renameFrom: undefined,
    renameTo: undefined,
    bodyStart: undefined,
  };

  for (let index = 1; index < lines.length; index += 1) {
    const line = lines[index] ?? '';

    if (line.startsWith('--- ')) {
      header.bodyStart = index;
      break;
    }

    if (isBinaryMarker(line, index === lines.length - 1, { index, context })) {
      header.binary = true;
      break;
    }

    applyHeaderLine(header, line, { index, context });
  }

  return header;
}

interface LineRef {
  index: number;
  context: Context;
}

function isBinaryMarker(line: string, isLast: boolean, at: LineRef): boolean {
  if (line.startsWith('GIT binary patch')) {
    return true;
  }

  if (!line.startsWith('Binary files ')) {
    return false;
  }

  if (!isLast) {
    fail(`unexpected text after '${line}'`, at.index + 1, at.context);
  }

  return true;
}

const IGNORED_HEADERS = [
  'index ',
  'old mode ',
  'new mode ',
  'similarity index ',
  'dissimilarity index ',
];

function applyHeaderLine(header: Header, line: string, at: LineRef): void {
  if (line.startsWith('new file mode ')) {
    header.added = true;
  } else if (line.startsWith('deleted file mode ')) {
    header.deleted = true;
  } else if (line.startsWith('rename from ')) {
    header.renameFrom = headerPath(line.slice('rename from '.length), at);
  } else if (line.startsWith('rename to ')) {
    header.renameTo = headerPath(line.slice('rename to '.length), at);
  } else if (line.startsWith('copy from ') || line.startsWith('copy to ')) {
    fail(`copy headers are not supported: '${line}'`, at.index, at.context);
  } else if (!IGNORED_HEADERS.some((prefix) => line.startsWith(prefix))) {
    fail(`unexpected header line '${line}'`, at.index, at.context);
  }
}

function headerPath(text: string, at: LineRef): string {
  const path = readPath(text);

  if (path === undefined) {
    fail(`malformed path '${text}'`, at.index, at.context);
  }

  return path;
}

function statusOf(header: Header, context: Context): FileDiffStatus {
  const renamed = header.renameFrom !== undefined || header.renameTo !== undefined;

  if (renamed && (header.renameFrom === undefined || header.renameTo === undefined)) {
    fail("'rename from' and 'rename to' must appear together", 0, context);
  }

  if ([header.added, header.deleted, renamed].filter(Boolean).length > 1) {
    fail('conflicting new file, deleted file and rename headers', 0, context);
  }

  if (header.added) {
    return FileDiffStatus.added;
  }

  if (header.deleted) {
    return FileDiffStatus.deleted;
  }

  return renamed ? FileDiffStatus.renamed : FileDiffStatus.modified;
}

interface MaybePathPair {
  oldPath: string | undefined;
  newPath: string | undefined;
}

interface BodyPaths extends MaybePathPair {
  present: boolean;
}

function parseBodyPaths(body: string[], bodyStart: number, context: Context): BodyPaths {
  if (body.length === 0) {
    return { present: false, oldPath: undefined, newPath: undefined };
  }

  const plusLine = body[1];

  if (plusLine?.startsWith('+++ ') !== true) {
    fail("expected a '+++' line", bodyStart + 1, context);
  }

  return {
    present: true,
    oldPath: prefixedPath(body[0]?.slice(4) ?? '', 'a/', { index: bodyStart, context }),
    newPath: prefixedPath(plusLine.slice(4), 'b/', { index: bodyStart + 1, context }),
  };
}

function prefixedPath(text: string, prefix: string, at: LineRef): string | undefined {
  if (text === '/dev/null') {
    return undefined;
  }

  const label = text.startsWith('"') && text.endsWith('"\t') ? text.slice(0, -1) : text;
  const path = headerPath(label, at);

  if (!path.startsWith(prefix)) {
    fail(`expected the path '${path}' to start with '${prefix}'`, at.index, at.context);
  }

  return path.slice(prefix.length);
}

type PathSources = [Header, BodyPaths, PathPair | undefined];

function candidatePaths([header, body, git]: PathSources): MaybePathPair {
  return {
    oldPath: header.renameFrom ?? body.oldPath ?? git?.oldPath,
    newPath: header.renameTo ?? body.newPath ?? git?.newPath,
  };
}

function resolvePaths(status: FileDiffStatus, sources: PathSources, context: Context): PathPair {
  const { oldPath, newPath } = candidatePaths(sources);

  if (status === FileDiffStatus.added || status === FileDiffStatus.deleted) {
    return samePaths(status === FileDiffStatus.added ? newPath : oldPath, context);
  }

  if (oldPath === undefined || newPath === undefined) {
    fail('cannot determine the file paths', 0, context);
  }

  if (status === FileDiffStatus.modified && oldPath !== newPath) {
    fail(`'${oldPath}' and '${newPath}' differ but there are no rename headers`, 0, context);
  }

  return { oldPath, newPath };
}

function samePaths(path: string | undefined, context: Context): PathPair {
  if (path === undefined) {
    fail('cannot determine the file path', 0, context);
  }

  return { oldPath: path, newPath: path };
}

function assertPathsAgree(
  paths: PathPair,
  sources: [MaybePathPair, PathPair | undefined],
  context: Context,
): void {
  for (const source of sources) {
    const oldDiffers = source?.oldPath !== undefined && source.oldPath !== paths.oldPath;
    const newDiffers = source?.newPath !== undefined && source.newPath !== paths.newPath;

    if (oldDiffers || newDiffers) {
      fail(
        `the paths in this section disagree ('${paths.oldPath}' → '${paths.newPath}')`,
        0,
        context,
      );
    }
  }
}

function assertDevNullMatchesStatus(
  status: FileDiffStatus,
  body: BodyPaths,
  context: Context,
): void {
  if (!body.present) {
    return;
  }

  const expectOldNull = status === FileDiffStatus.added;
  const expectNewNull = status === FileDiffStatus.deleted;

  if (
    (body.oldPath === undefined) !== expectOldNull ||
    (body.newPath === undefined) !== expectNewNull
  ) {
    fail(`'/dev/null' on the ---/+++ lines does not match a ${status} file`, 0, context);
  }
}

function parseGitLine(rest: string): PathPair | undefined {
  if (rest.startsWith('"')) {
    return parseQuotedGitLine(rest);
  }

  const quotedSecond = rest.indexOf(' "');

  if (quotedSecond !== -1) {
    return stripPrefixes(rest.slice(0, quotedSecond), readPath(rest.slice(quotedSecond + 1)));
  }

  return splitAtMiddle(rest);
}

function parseQuotedGitLine(rest: string): PathPair | undefined {
  const first = readQuoted(rest);

  if (first?.rest.startsWith(' ') !== true) {
    return undefined;
  }

  return stripPrefixes(first.path, readPath(first.rest.slice(1)));
}

function splitAtMiddle(rest: string): PathPair | undefined {
  const middle = (rest.length - 1) / 2;

  if (!Number.isInteger(middle) || rest[middle] !== ' ') {
    return undefined;
  }

  const pair = stripPrefixes(rest.slice(0, middle), rest.slice(middle + 1));

  return pair?.oldPath === pair?.newPath ? pair : undefined;
}

function stripPrefixes(oldText: string, newText: string | undefined): PathPair | undefined {
  if (!oldText.startsWith('a/') || newText?.startsWith('b/') !== true) {
    return undefined;
  }

  return { oldPath: oldText.slice(2), newPath: newText.slice(2) };
}

function readPath(text: string): string | undefined {
  if (text.startsWith('"')) {
    const token = readQuoted(text);

    return token?.rest === '' ? token.path : undefined;
  }

  const tab = text.indexOf('\t');

  return tab === -1 ? text : text.slice(0, tab);
}

interface QuotedToken {
  path: string;
  rest: string;
}

function readQuoted(text: string): QuotedToken | undefined {
  const bytes: number[] = [];
  const encoder = new TextEncoder();
  let index = 1;

  while (index < text.length) {
    const char = String.fromCodePoint(text.codePointAt(index) ?? 0);

    if (char === '"') {
      const path = decodeUtf8(bytes);

      return path === undefined ? undefined : { path, rest: text.slice(index + 1) };
    }

    if (char === '\\') {
      const consumed = readEscape(text, index + 1, bytes);

      if (consumed === 0) {
        return undefined;
      }

      index += 1 + consumed;
    } else {
      bytes.push(...encoder.encode(char));
      index += char.length;
    }
  }

  return undefined;
}

const C_ESCAPES: Readonly<Record<string, number>> = {
  a: 7,
  b: 8,
  t: 9,
  n: 10,
  v: 11,
  f: 12,
  r: 13,
  '"': 34,
  '\\': 92,
};

function readEscape(text: string, start: number, bytes: number[]): number {
  const octal = /^[0-3][0-7]{2}/.exec(text.slice(start, start + 3));

  if (octal !== null) {
    bytes.push(Number.parseInt(octal[0], 8));

    return 3;
  }

  const escaped = C_ESCAPES[text.charAt(start)];

  if (escaped === undefined) {
    return 0;
  }

  bytes.push(escaped);

  return 1;
}

function decodeUtf8(bytes: number[]): string | undefined {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      Uint8Array.from(bytes),
    );
  } catch {
    return undefined;
  }
}

interface HunkHeader {
  index: number;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
}

function parseHunks(body: string[], bodyStart: number, context: HunkContext): DiffHunk[] {
  const headers = hunkHeaders(body, bodyStart, context);
  const parsed = parseHunkBodies(body.slice(2), bodyStart + 2, context);

  if (parsed.length !== headers.length) {
    fail('hunk headers and hunk bodies do not line up', bodyStart, context);
  }

  const counted = parsed.reduce((total, lines) => total + 1 + lines.length, 2);

  if (counted !== body.length) {
    fail('unexpected lines between or after hunks', bodyStart, context);
  }

  return orderHunks(headers, parsed, context).map(({ header, lines }) =>
    toHunk(header, lines, context),
  );
}

interface RawHunk {
  header: HunkHeader;
  lines: string[];
}

function orderHunks(headers: HunkHeader[], parsed: string[][], context: HunkContext): RawHunk[] {
  const hunks = headers
    .map((header, position) => ({ header, lines: parsed[position] ?? [] }))
    .sort((a, b) => a.header.oldStart - b.header.oldStart || a.header.newStart - b.header.newStart);

  hunks.forEach(({ header }, position) => {
    const previous = hunks[position - 1]?.header;

    assertHunkFitsStatus(header, context);

    if (previous !== undefined && overlaps(previous, header)) {
      fail('hunk overlaps the hunk before it', header.index, context);
    }
  });

  return hunks;
}

const SideShape = { empty: 'empty', lines: 'lines', invalid: 'invalid' } as const;

type SideShape = (typeof SideShape)[keyof typeof SideShape];

function assertHunkFitsStatus(header: HunkHeader, context: HunkContext): void {
  const oldSide = sideShape(header.oldStart, header.oldLines);
  const newSide = sideShape(header.newStart, header.newLines);
  const fits =
    oldSide !== SideShape.invalid &&
    newSide !== SideShape.invalid &&
    (context.status !== FileDiffStatus.added || oldSide === SideShape.empty) &&
    (context.status !== FileDiffStatus.deleted || newSide === SideShape.empty);

  if (!fits) {
    fail(`hunk does not fit a ${context.status} file`, header.index, context);
  }
}

function sideShape(start: number, lines: number): SideShape {
  if (start === 0) {
    return lines === 0 ? SideShape.empty : SideShape.invalid;
  }

  return SideShape.lines;
}

function overlaps(previous: HunkHeader, next: HunkHeader): boolean {
  return (
    next.oldStart < previous.oldStart + Math.max(previous.oldLines, 1) ||
    next.newStart < previous.newStart + Math.max(previous.newLines, 1)
  );
}

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

function hunkHeaders(body: string[], bodyStart: number, context: Context): HunkHeader[] {
  const headers: HunkHeader[] = [];

  body.forEach((line, offset) => {
    if (!line.startsWith('@@')) {
      return;
    }

    const match = HUNK_HEADER.exec(line);
    const index = bodyStart + offset;

    if (match === null) {
      fail(`malformed hunk header '${line}'`, index, context);
    }

    headers.push({
      index,
      oldStart: Number(match[1]),
      oldLines: match[2] === undefined ? 1 : Number(match[2]),
      newStart: Number(match[3]),
      newLines: match[4] === undefined ? 1 : Number(match[4]),
    });
  });

  return headers;
}

function parseHunkBodies(hunkLines: string[], hunksStart: number, context: Context): string[][] {
  const patches = parsePatchOrFail(hunkLines, hunksStart, context);
  const [patch] = patches;

  if (patches.length !== 1 || patch === undefined) {
    fail(`expected one file in this section, found ${String(patches.length)}`, hunksStart, context);
  }

  return patch.hunks.map((hunk) => hunk.lines);
}

function parsePatchOrFail(hunkLines: string[], hunksStart: number, context: Context): ParsedDiff[] {
  try {
    return parsePatch(`${hunkLines.join('\n')}\n`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const reportedLine = /line (\d+)/.exec(reason)?.[1];
    const index = reportedLine === undefined ? hunksStart : hunksStart + Number(reportedLine) - 1;

    fail(`invalid hunk body: ${reason}`, index, context);
  }
}

function toHunk(header: HunkHeader, rawLines: string[], context: HunkContext): DiffHunk {
  const { lines, oldNoNewlineAtEnd, newNoNewlineAtEnd } = stripMarkers(rawLines, header, context);
  const oldCount = lines.filter((line) => line.startsWith('-') || line.startsWith(' ')).length;
  const newCount = lines.filter((line) => line.startsWith('+') || line.startsWith(' ')).length;

  if (oldCount !== header.oldLines || newCount !== header.newLines) {
    fail(
      `hunk has ${String(oldCount)} old and ${String(newCount)} new lines, header says ${String(header.oldLines)} and ${String(header.newLines)}`,
      header.index,
      context,
    );
  }

  if (!lines.some((line) => !line.startsWith(' '))) {
    fail('hunk has no added or removed line', header.index, context);
  }

  return {
    repoId: context.repoId,
    filePath: context.filePath,
    oldStart: header.oldStart,
    oldLines: header.oldLines,
    newStart: header.newStart,
    newLines: header.newLines,
    lines,
    oldNoNewlineAtEnd,
    newNoNewlineAtEnd,
  };
}

interface StrippedLines {
  lines: string[];
  oldNoNewlineAtEnd: boolean;
  newNoNewlineAtEnd: boolean;
}

function stripMarkers(rawLines: string[], header: HunkHeader, context: Context): StrippedLines {
  const result: StrippedLines = { lines: [], oldNoNewlineAtEnd: false, newNoNewlineAtEnd: false };

  for (const line of rawLines) {
    const kind = line.charAt(0);

    if (kind === '\\') {
      markNoNewline(result, header, context);
    } else if (kind === ' ' || kind === '+' || kind === '-') {
      assertSideOpen(result, kind, { index: header.index, context });
      result.lines.push(line);
    } else {
      fail(`invalid hunk line '${line}'`, header.index, context);
    }
  }

  return result;
}

function markNoNewline(result: StrippedLines, header: HunkHeader, context: Context): void {
  const previous = result.lines.at(-1)?.charAt(0);

  if (previous === undefined) {
    fail("'\\ No newline at end of file' with no line before it", header.index, context);
  }

  const marksOld = previous !== '+';
  const marksNew = previous !== '-';

  if ((marksOld && result.oldNoNewlineAtEnd) || (marksNew && result.newNoNewlineAtEnd)) {
    fail("repeated '\\ No newline at end of file' marker", header.index, context);
  }

  result.oldNoNewlineAtEnd ||= marksOld;
  result.newNoNewlineAtEnd ||= marksNew;
}

function assertSideOpen(result: StrippedLines, kind: string, at: LineRef): void {
  const closed =
    (kind !== '+' && result.oldNoNewlineAtEnd) || (kind !== '-' && result.newNoNewlineAtEnd);

  if (closed) {
    fail("line after the '\\ No newline at end of file' marker for its side", at.index, at.context);
  }
}

function pathKey(file: FileDiff): string {
  return file.status === FileDiffStatus.deleted ? file.oldPath : file.newPath;
}

const STATUS_RANK: Readonly<Record<FileDiffStatus, number>> = {
  [FileDiffStatus.deleted]: 0,
  [FileDiffStatus.added]: 1,
  [FileDiffStatus.modified]: 2,
  [FileDiffStatus.renamed]: 3,
};

function compareFiles(left: FileDiff, right: FileDiff): number {
  return (
    compareCodePoints(pathKey(left), pathKey(right)) ||
    compareCodePoints(left.oldPath, right.oldPath) ||
    STATUS_RANK[left.status] - STATUS_RANK[right.status]
  );
}
