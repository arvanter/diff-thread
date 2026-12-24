import { describe, expect, it } from 'vitest';
import { DiffParseError, parseDiff } from '../src/pipeline/index.js';
import type { DiffHunk, FileDiff } from '../src/types/index.js';

const REPO = 'example.com/acme/repo';
const MARKER = String.raw`\ No newline at end of file`;

function diffText(...lines: string[]): string {
  return `${lines.join('\n')}\n`;
}

function parse(rawDiff: string): FileDiff[] {
  return parseDiff({ repoId: REPO, rawDiff });
}

function file(
  fields: Pick<FileDiff, 'oldPath' | 'newPath' | 'status'> & Partial<FileDiff>,
): FileDiff {
  return { repoId: REPO, binary: false, hunks: [], ...fields };
}

function hunk(
  fields: Pick<DiffHunk, 'filePath' | 'oldStart' | 'oldLines' | 'newStart' | 'newLines' | 'lines'> &
    Partial<DiffHunk>,
): DiffHunk {
  return { repoId: REPO, oldNoNewlineAtEnd: false, newNoNewlineAtEnd: false, ...fields };
}

function parseError(rawDiff: string): DiffParseError {
  try {
    parse(rawDiff);
  } catch (error) {
    if (error instanceof DiffParseError) {
      return error;
    }

    throw error;
  }

  throw new Error('expected parseDiff to throw a DiffParseError');
}

const MODIFIED = [
  'diff --git a/src/mod.ts b/src/mod.ts',
  'index 814f4a4..879de50 100644',
  '--- a/src/mod.ts',
  '+++ b/src/mod.ts',
  '@@ -1,2 +1,2 @@ export function mod() {',
  ' one',
  '-two',
  '+TWO',
];

const ADDED = [
  'diff --git a/src/added.ts b/src/added.ts',
  'new file mode 100644',
  'index 0000000..3e75765',
  '--- /dev/null',
  '+++ b/src/added.ts',
  '@@ -0,0 +1 @@',
  '+new',
];

const DELETED = [
  'diff --git a/src/deleted.ts b/src/deleted.ts',
  'deleted file mode 100644',
  'index 286c5f5..0000000',
  '--- a/src/deleted.ts',
  '+++ /dev/null',
  '@@ -1 +0,0 @@',
  '-gone',
];

const PURE_RENAME = [
  'diff --git a/src/old-name.ts b/src/new-name.ts',
  'similarity index 100%',
  'rename from src/old-name.ts',
  'rename to src/new-name.ts',
];

describe('parseDiff — file status', () => {
  it('returns no files for an empty diff', () => {
    expect(parse('')).toEqual([]);
  });

  it('parses a modified file, discarding the function-context text after @@', () => {
    expect(parse(diffText(...MODIFIED))).toEqual([
      file({
        oldPath: 'src/mod.ts',
        newPath: 'src/mod.ts',
        status: 'modified',
        hunks: [
          hunk({
            filePath: 'src/mod.ts',
            oldStart: 1,
            oldLines: 2,
            newStart: 1,
            newLines: 2,
            lines: [' one', '-two', '+TWO'],
          }),
        ],
      }),
    ]);
  });

  it('parses an added file with unified-diff start lines (0 for the empty side)', () => {
    expect(parse(diffText(...ADDED))).toEqual([
      file({
        oldPath: 'src/added.ts',
        newPath: 'src/added.ts',
        status: 'added',
        hunks: [
          hunk({
            filePath: 'src/added.ts',
            oldStart: 0,
            oldLines: 0,
            newStart: 1,
            newLines: 1,
            lines: ['+new'],
          }),
        ],
      }),
    ]);
  });

  it('parses a deleted file, with the hunk on the base-side path', () => {
    expect(parse(diffText(...DELETED))).toEqual([
      file({
        oldPath: 'src/deleted.ts',
        newPath: 'src/deleted.ts',
        status: 'deleted',
        hunks: [
          hunk({
            filePath: 'src/deleted.ts',
            oldStart: 1,
            oldLines: 1,
            newStart: 0,
            newLines: 0,
            lines: ['-gone'],
          }),
        ],
      }),
    ]);
  });

  it('keeps an empty added file and an empty deleted file, with zero hunks', () => {
    const raw = diffText(
      'diff --git a/empty-new.ts b/empty-new.ts',
      'new file mode 100644',
      'index 0000000..e69de29',
      'diff --git a/empty-old.ts b/empty-old.ts',
      'deleted file mode 100644',
      'index e69de29..0000000',
    );

    expect(parse(raw)).toEqual([
      file({ oldPath: 'empty-new.ts', newPath: 'empty-new.ts', status: 'added' }),
      file({ oldPath: 'empty-old.ts', newPath: 'empty-old.ts', status: 'deleted' }),
    ]);
  });

  it('keeps a pure rename as renamed with zero hunks', () => {
    expect(parse(diffText(...PURE_RENAME))).toEqual([
      file({ oldPath: 'src/old-name.ts', newPath: 'src/new-name.ts', status: 'renamed' }),
    ]);
  });

  it('keeps a rename with edits as renamed, with hunks on the new path', () => {
    const raw = diffText(
      'diff --git a/src/format.ts b/src/formatting.ts',
      'similarity index 75%',
      'rename from src/format.ts',
      'rename to src/formatting.ts',
      'index d68dd40..5790697 100644',
      '--- a/src/format.ts',
      '+++ b/src/formatting.ts',
      '@@ -3,2 +3,2 @@',
      ' c',
      '-d',
      '+D',
    );

    expect(parse(raw)).toEqual([
      file({
        oldPath: 'src/format.ts',
        newPath: 'src/formatting.ts',
        status: 'renamed',
        hunks: [
          hunk({
            filePath: 'src/formatting.ts',
            oldStart: 3,
            oldLines: 2,
            newStart: 3,
            newLines: 2,
            lines: [' c', '-d', '+D'],
          }),
        ],
      }),
    ]);
  });

  it('marks binary files, modified and added, with no hunks', () => {
    const raw = diffText(
      'diff --git a/img/a.png b/img/a.png',
      'index bdc955b..8835708 100644',
      'Binary files a/img/a.png and b/img/a.png differ',
      'diff --git a/img/b.png b/img/b.png',
      'new file mode 100644',
      'index 0000000..8835708',
      'Binary files /dev/null and b/img/b.png differ',
    );

    expect(parse(raw)).toEqual([
      file({ oldPath: 'img/a.png', newPath: 'img/a.png', status: 'modified', binary: true }),
      file({ oldPath: 'img/b.png', newPath: 'img/b.png', status: 'added', binary: true }),
    ]);
  });

  it('accepts a GIT binary patch body as binary, ignoring its contents', () => {
    const raw = diffText(
      'diff --git a/blob.bin b/blob.bin',
      'index bdc955b..8835708 100644',
      'GIT binary patch',
      'literal 2',
      'JcmZQ%00093',
      '',
      'literal 2',
      'JcmZQ!00092',
      '',
      ...MODIFIED,
    );

    expect(parse(raw).map(({ newPath, binary, hunks }) => [newPath, binary, hunks.length])).toEqual(
      [
        ['blob.bin', true, 0],
        ['src/mod.ts', false, 1],
      ],
    );
  });

  it('keeps a mode-only change as modified with zero hunks', () => {
    const raw = diffText('diff --git a/run.sh b/run.sh', 'old mode 100644', 'new mode 100755');

    expect(parse(raw)).toEqual([
      file({ oldPath: 'run.sh', newPath: 'run.sh', status: 'modified' }),
    ]);
  });

  it('parses a submodule pointer change as an ordinary modified text hunk', () => {
    const raw = diffText(
      'diff --git a/vendor/lib b/vendor/lib',
      'index 1111111..2222222 160000',
      '--- a/vendor/lib',
      '+++ b/vendor/lib',
      '@@ -1 +1 @@',
      '-Subproject commit 1111111111111111111111111111111111111111',
      '+Subproject commit 2222222222222222222222222222222222222222',
    );

    expect(parse(raw)).toEqual([
      file({
        oldPath: 'vendor/lib',
        newPath: 'vendor/lib',
        status: 'modified',
        hunks: [
          hunk({
            filePath: 'vendor/lib',
            oldStart: 1,
            oldLines: 1,
            newStart: 1,
            newLines: 1,
            lines: [
              '-Subproject commit 1111111111111111111111111111111111111111',
              '+Subproject commit 2222222222222222222222222222222222222222',
            ],
          }),
        ],
      }),
    ]);
  });

  it('parses a modified symlink as a text hunk of its target path', () => {
    const raw = diffText(
      'diff --git a/link b/link',
      'index 1111111..2222222 120000',
      '--- a/link',
      '+++ b/link',
      '@@ -1 +1 @@',
      '-old-target',
      MARKER,
      '+new-target',
      MARKER,
    );

    expect(parse(raw)[0]).toMatchObject({
      status: 'modified',
      hunks: [
        {
          lines: ['-old-target', '+new-target'],
          oldNoNewlineAtEnd: true,
          newNoNewlineAtEnd: true,
        },
      ],
    });
  });

  it('orders a type change (symlink → file) at one path as deleted, then added', () => {
    const deleteLink = [
      'diff --git a/link b/link',
      'deleted file mode 120000',
      'index 1de5659..0000000',
      '--- a/link',
      '+++ /dev/null',
      '@@ -1 +0,0 @@',
      '-target',
      String.raw`\ No newline at end of file`,
    ];
    const addFile = [
      'diff --git a/link b/link',
      'new file mode 100644',
      'index 0000000..3f899ea',
      '--- /dev/null',
      '+++ b/link',
      '@@ -0,0 +1 @@',
      '+now a file',
    ];

    const expected = [
      file({
        oldPath: 'link',
        newPath: 'link',
        status: 'deleted',
        hunks: [
          hunk({
            filePath: 'link',
            oldStart: 1,
            oldLines: 1,
            newStart: 0,
            newLines: 0,
            lines: ['-target'],
            oldNoNewlineAtEnd: true,
          }),
        ],
      }),
      file({
        oldPath: 'link',
        newPath: 'link',
        status: 'added',
        hunks: [
          hunk({
            filePath: 'link',
            oldStart: 0,
            oldLines: 0,
            newStart: 1,
            newLines: 1,
            lines: ['+now a file'],
          }),
        ],
      }),
    ];

    expect(parse(diffText(...deleteLink, ...addFile))).toEqual(expected);
    expect(parse(diffText(...addFile, ...deleteLink))).toEqual(expected);
  });
});

describe('parseDiff — paths', () => {
  it('unquotes C-quoted paths, including escapes and UTF-8 octal bytes', () => {
    const raw = diffText(
      String.raw`diff --git "a/caf\303\251 \"q\"\t.ts" "b/caf\303\251 \"q\"\t.ts"`,
      'index 1111111..2222222 100644',
      `${String.raw`--- "a/caf\303\251 \"q\"\t.ts"`}\t`,
      `${String.raw`+++ "b/caf\303\251 \"q\"\t.ts"`}\t`,
      '@@ -1 +1 @@',
      '-x',
      '+y',
    );

    const [parsed] = parse(raw);

    expect(parsed?.oldPath).toBe('café "q"\t.ts');
    expect(parsed?.newPath).toBe('café "q"\t.ts');
    expect(parsed?.hunks[0]?.filePath).toBe('café "q"\t.ts');
  });

  it('unquotes a path that appears only on the diff --git line', () => {
    const raw = diffText(
      String.raw`diff --git "a/back\\slash.ts" "b/back\\slash.ts"`,
      'new file mode 100644',
      'index 0000000..e69de29',
    );

    expect(parse(raw)).toEqual([
      file({
        oldPath: String.raw`back\slash.ts`,
        newPath: String.raw`back\slash.ts`,
        status: 'added',
      }),
    ]);
  });

  it('keeps a leading byte-order mark in a quoted path', () => {
    const raw = diffText(
      String.raw`diff --git "a/\357\273\277a\tb.ts" "b/\357\273\277a\tb.ts"`,
      'new file mode 100644',
      'index 0000000..e69de29',
    );

    expect(parse(raw)[0]?.newPath).toBe('﻿a\tb.ts');
  });

  it('unquotes rename from / rename to paths', () => {
    const raw = diffText(
      String.raw`diff --git "a/old\"name.ts" "b/new\"name.ts"`,
      'similarity index 100%',
      String.raw`rename from "old\"name.ts"`,
      String.raw`rename to "new\"name.ts"`,
    );

    expect(parse(raw)).toEqual([
      file({ oldPath: 'old"name.ts', newPath: 'new"name.ts', status: 'renamed' }),
    ]);
  });

  it('reads an unquoted path with a space, dropping the trailing tab git adds', () => {
    const raw = diffText(
      'diff --git a/sp ace.ts b/sp ace.ts',
      'index 1111111..2222222 100644',
      '--- a/sp ace.ts\t',
      '+++ b/sp ace.ts\t',
      '@@ -1 +1 @@',
      '-x',
      '+y',
    );

    expect(parse(raw).map(({ oldPath, newPath }) => [oldPath, newPath])).toEqual([
      ['sp ace.ts', 'sp ace.ts'],
    ]);
  });

  it('reads paths containing " b/" from the ---/+++ lines and from the diff --git line', () => {
    const raw = diffText(
      'diff --git a/src/x b/y.ts b/src/x b/y.ts',
      'index 1111111..2222222 100644',
      '--- a/src/x b/y.ts\t',
      '+++ b/src/x b/y.ts\t',
      '@@ -1 +1 @@',
      '-x',
      '+y',
      'diff --git a/tools/a b/run.sh b/tools/a b/run.sh',
      'old mode 100644',
      'new mode 100755',
    );

    expect(parse(raw).map(({ oldPath, newPath }) => [oldPath, newPath])).toEqual([
      ['src/x b/y.ts', 'src/x b/y.ts'],
      ['tools/a b/run.sh', 'tools/a b/run.sh'],
    ]);
  });
});

describe('parseDiff — line separators in paths', () => {
  it.each(['\u2028', '\u2029'])('parses a path containing %j without hanging', (separator) => {
    const path = `x${separator}y.ts`;
    const raw = diffText(
      `diff --git a/${path} b/${path}`,
      'index 1111111..2222222 100644',
      `--- a/${path}`,
      `+++ b/${path}`,
      '@@ -1 +1 @@',
      '-a',
      '+b',
    );

    expect(parse(raw).map((f) => [f.newPath, f.hunks.length])).toEqual([[path, 1]]);
  });
});

describe('parseDiff — hunk bodies', () => {
  function singleHunk(...body: string[]): DiffHunk | undefined {
    const raw = diffText('diff --git a/f.ts b/f.ts', '--- a/f.ts', '+++ b/f.ts', ...body);

    return parse(raw)[0]?.hunks[0];
  }

  it('records a no-newline marker after a removed line on the old side only', () => {
    const parsed = singleHunk('@@ -1 +1 @@', '-a', String.raw`\ No newline at end of file`, '+a');

    expect(parsed).toMatchObject({
      lines: ['-a', '+a'],
      oldNoNewlineAtEnd: true,
      newNoNewlineAtEnd: false,
    });
  });

  it('records a no-newline marker after an added line on the new side only', () => {
    const parsed = singleHunk('@@ -1 +1 @@', '-a', '+a', String.raw`\ No newline at end of file`);

    expect(parsed).toMatchObject({
      lines: ['-a', '+a'],
      oldNoNewlineAtEnd: false,
      newNoNewlineAtEnd: true,
    });
  });

  it('records a no-newline marker after a context line on both sides', () => {
    const parsed = singleHunk(
      '@@ -1,2 +1,2 @@',
      '-a',
      '+b',
      ' c',
      String.raw`\ No newline at end of file`,
    );

    expect(parsed).toMatchObject({
      lines: ['-a', '+b', ' c'],
      oldNoNewlineAtEnd: true,
      newNoNewlineAtEnd: true,
    });
  });

  it('preserves a carriage return at the end of a content line', () => {
    const parsed = singleHunk('@@ -1 +1 @@', '-a\r', '+a');

    expect(parsed?.lines).toEqual(['-a\r', '+a']);
  });

  it('sorts hunks by position, whatever their input order', () => {
    const raw = diffText(
      'diff --git a/f.ts b/f.ts',
      '--- a/f.ts',
      '+++ b/f.ts',
      '@@ -20 +20 @@',
      '-late',
      '+LATE',
      '@@ -2 +2 @@',
      '-early',
      '+EARLY',
    );

    expect(parse(raw)[0]?.hunks.map((h) => h.oldStart)).toEqual([2, 20]);
  });
});

describe('parseDiff — determinism', () => {
  const sections = [MODIFIED, ADDED, DELETED, PURE_RENAME];

  it('gives identical output for any input order, sorted by path', () => {
    const forward = parse(diffText(...sections.flat()));
    const reversed = parse(diffText(...[...sections].reverse().flat()));

    expect(reversed).toEqual(forward);
    expect(forward.map((f) => f.newPath)).toEqual([
      'src/added.ts',
      'src/deleted.ts',
      'src/mod.ts',
      'src/new-name.ts',
    ]);
  });

  it('sorts a renamed file by its new path', () => {
    const renamed = (from: string, to: string): string[] => [
      `diff --git a/${from} b/${to}`,
      'similarity index 100%',
      `rename from ${from}`,
      `rename to ${to}`,
    ];
    const raw = diffText(...renamed('a.ts', 'z.ts'), ...renamed('y.ts', 'b.ts'));

    expect(parse(raw).map((f) => f.newPath)).toEqual(['b.ts', 'z.ts']);
  });

  it('sorts a file renamed to the path of a deleted one by their old paths', () => {
    const raw = diffText(
      ...DELETED,
      'diff --git a/src/a.ts b/src/deleted.ts',
      'similarity index 100%',
      'rename from src/a.ts',
      'rename to src/deleted.ts',
    );

    expect(parse(raw).map((f) => `${f.status} ${f.oldPath}`)).toEqual([
      'renamed src/a.ts',
      'deleted src/deleted.ts',
    ]);
  });

  it('gives identical output when parsing the same text twice', () => {
    const raw = diffText(...sections.flat());

    expect(JSON.stringify(parse(raw))).toBe(JSON.stringify(parse(raw)));
  });

  it('sorts paths by code point, not UTF-16 code unit', () => {
    const emptyAdded = (path: string): string[] => [
      `diff --git a/${path} b/${path}`,
      'new file mode 100644',
      'index 0000000..e69de29',
    ];
    const raw = diffText(...emptyAdded('\u{1F600}.ts'), ...emptyAdded('～.ts'));

    expect(parse(raw).map((f) => f.newPath)).toEqual(['～.ts', '\u{1F600}.ts']);
  });
});

describe('parseDiff — malformed input', () => {
  it('rejects text before the first diff --git line', () => {
    const error = parseError(diffText('stray text', ...MODIFIED));

    expect(error.line).toBe(1);
    expect(error.filePath).toBeUndefined();
  });

  it('rejects an unknown extended header line', () => {
    const error = parseError(
      diffText('diff --git a/x.ts b/x.ts', 'frobnicate 1', '--- a/x.ts', '+++ b/x.ts'),
    );

    expect(error.line).toBe(2);
    expect(error.filePath).toBe('x.ts');
    expect(error.message).toContain('frobnicate');
  });

  it('escapes control characters and caps the length of error messages', () => {
    const hostile = `\u001b]0;pwned\u0007\u009b2J${'x'.repeat(1000)}`;
    const error = parseError(diffText('diff --git a/x.ts b/x.ts', hostile));

    const controls = Array.from(error.message).filter((char) => {
      const code = char.codePointAt(0) ?? 0;

      return code < 0x20 || (code >= 0x7f && code <= 0x9f);
    });

    expect(controls).toEqual([]);
    expect(error.message).toContain(String.raw`\u001b`);
    expect(Array.from(error.message).length).toBeLessThanOrEqual(301);
  });

  it('rejects copy headers, which the adapter contract excludes', () => {
    const error = parseError(
      diffText(
        ...MODIFIED,
        'diff --git a/a.ts b/b.ts',
        'similarity index 100%',
        'copy from a.ts',
        'copy to b.ts',
      ),
    );

    expect(error.line).toBe(MODIFIED.length + 3);
    expect(error.filePath).toBe('b.ts');
    expect(error.message).toContain('copy');
  });

  it('names the new path when an error is inside a rename section', () => {
    const error = parseError(
      diffText(
        'diff --git a/old.ts b/new.ts',
        'similarity index 90%',
        'rename from old.ts',
        'rename to new.ts',
        '--- a/old.ts',
        '+++ b/new.ts',
        '@@ -1 +1 @@',
        '-a',
      ),
    );

    expect(error.filePath).toBe('new.ts');
  });

  it('rejects a hunk whose line count does not match its header', () => {
    const error = parseError(
      diffText('diff --git a/x.ts b/x.ts', '--- a/x.ts', '+++ b/x.ts', '@@ -1 +1 @@', '-a'),
    );

    expect(error.filePath).toBe('x.ts');
    expect(error.line).toBe(4);
  });

  it('rejects a hunk with no added or removed line', () => {
    const error = parseError(
      diffText('diff --git a/x.ts b/x.ts', '--- a/x.ts', '+++ b/x.ts', '@@ -1 +1 @@', ' a'),
    );

    expect(error.message).toContain('no added or removed line');
    expect(error.filePath).toBe('x.ts');
    expect(error.line).toBe(4);
  });

  it('rejects a hunk with more lines than its header counts', () => {
    const error = parseError(
      diffText(
        'diff --git a/x.ts b/x.ts',
        '--- a/x.ts',
        '+++ b/x.ts',
        '@@ -1 +1 @@',
        '-a',
        '+b',
        '+c',
      ),
    );

    expect(error.filePath).toBe('x.ts');
  });

  it('rejects a blank line inside a file body', () => {
    const error = parseError(
      diffText(
        'diff --git a/x.ts b/x.ts',
        '--- a/x.ts',
        '+++ b/x.ts',
        '@@ -1 +1 @@',
        '-a',
        '+b',
        '',
        '@@ -9 +9 @@',
        '-c',
        '+d',
      ),
    );

    expect(error.filePath).toBe('x.ts');
  });

  it('rejects a hunk header with no ---/+++ lines before it', () => {
    const error = parseError(diffText('diff --git a/x.ts b/x.ts', '@@ -1 +1 @@', '-a', '+b'));

    expect(error.line).toBe(2);
  });

  it.each([
    ['overlapping', '@@ -2,2 +2,2 @@'],
    ['identical', '@@ -1,2 +1,2 @@'],
  ])('rejects %s hunks, rather than ordering them by input', (_label, secondHeader) => {
    const error = parseError(
      diffText(
        'diff --git a/x.ts b/x.ts',
        '--- a/x.ts',
        '+++ b/x.ts',
        '@@ -1,2 +1,2 @@',
        ' a',
        '-b',
        '+B',
        secondHeader,
        ' b',
        '-c',
        '+C',
      ),
    );

    expect(error.filePath).toBe('x.ts');
    expect(error.message).toContain('overlaps');
  });

  it('rejects the same file appearing twice, rather than ordering it by input', () => {
    const error = parseError(diffText(...MODIFIED, ...ADDED, ...MODIFIED));

    expect(error.filePath).toBe('src/mod.ts');
    expect(error.line).toBe(MODIFIED.length + ADDED.length + 1);
  });

  it.each([
    ['new file + deleted file', ['new file mode 100644', 'deleted file mode 100644']],
    ['new file + rename', ['new file mode 100644', 'rename from y.ts', 'rename to x.ts']],
  ])('rejects conflicting status headers: %s', (_label, headers) => {
    const error = parseError(diffText('diff --git a/x.ts b/x.ts', ...headers));

    expect(error.message).toContain('conflicting');
  });

  it('rejects ---/+++ paths that disagree with the diff --git line', () => {
    const error = parseError(
      diffText(
        'diff --git a/x.ts b/x.ts',
        'new file mode 100644',
        '--- /dev/null',
        '+++ b/y.ts',
        '@@ -0,0 +1 @@',
        '+a',
      ),
    );

    expect(error.message).toContain('disagree');
  });

  it.each([
    ['an added file without --- /dev/null', ['new file mode 100644', '--- a/x.ts', '+++ b/x.ts']],
    ['a modified file with --- /dev/null', ['--- /dev/null', '+++ b/x.ts']],
    [
      'a deleted file without +++ /dev/null',
      ['deleted file mode 100644', '--- a/x.ts', '+++ b/x.ts'],
    ],
  ])('rejects %s', (_label, lines) => {
    const error = parseError(
      diffText('diff --git a/x.ts b/x.ts', ...lines, '@@ -1 +1 @@', '-a', '+b'),
    );

    expect(error.message).toContain('/dev/null');
  });

  it('rejects CRLF diff text', () => {
    const error = parseError(MODIFIED.map((line) => `${line}\r\n`).join(''));

    expect(error.line).toBe(1);
    expect(error.message).toContain('CRLF');
  });

  it.each([
    ['two markers in a row', ['@@ -1 +1 @@', '-a', MARKER, MARKER, '+b']],
    ['a line after the marker on the same side', ['@@ -1,2 +1 @@', '-a', MARKER, '-b', '+c']],
  ])('rejects %s', (_label, body) => {
    const error = parseError(
      diffText('diff --git a/x.ts b/x.ts', '--- a/x.ts', '+++ b/x.ts', ...body),
    );

    expect(error.message).toContain('No newline');
  });

  it.each([
    [
      'an added file whose hunk has old lines',
      'new file mode 100644',
      '--- /dev/null',
      '+++ b/x.ts',
      '@@ -1 +1 @@',
      '-a',
      '+b',
    ],
    [
      'a hunk starting at 0 with lines',
      null,
      '--- a/x.ts',
      '+++ b/x.ts',
      '@@ -0,1 +1 @@',
      '-a',
      '+b',
    ],
  ])('rejects %s', (_label, header, ...body) => {
    const lines = header === null ? body : [header, ...body];
    const error = parseError(diffText('diff --git a/x.ts b/x.ts', ...(lines as string[])));

    expect(error.message).toContain('does not fit');
  });

  it('rejects different old and new paths without rename headers', () => {
    const error = parseError(
      diffText('diff --git a/x.ts b/y.ts', '--- a/x.ts', '+++ b/y.ts', '@@ -1 +1 @@', '-a', '+b'),
    );

    expect(error.message).toContain('rename');
  });
});
