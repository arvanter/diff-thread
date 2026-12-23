import {
  FileDiffStatus,
  LeftOutReason,
  MechanicalReason,
  Side,
  type CodeRange,
  type DiffHunk,
  type FileCode,
  type ReviewPackage,
  type SetAsideFile,
  type SymbolChange,
  type SymbolId,
  type SymbolRanges,
  type Walkthrough,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { codeFiles } from '../../src/model/code-files.js';
import { codeParts, type CodePart, type CodeParts } from '../../src/model/code-parts.js';
import { codeRefs, type RefTo } from '../../src/model/code-refs.js';
import { LimitKind } from '../../src/model/file-limits.js';
import { reviewOf, type Review } from '../../src/model/review.js';
import { SetAsideKind } from '../../src/model/set-aside.js';
import { markedFile } from '../helpers/marked-file.js';
import {
  REPO,
  added,
  fullStep,
  modified,
  packageOf,
  removed,
  signatureChanged,
  story,
  symbolAt,
  unchanged,
} from '../helpers/review-package.js';

const FILE = 'src/pay.ts';
const pay = symbolAt(FILE, 'pay');

type Rest = Partial<Omit<ReviewPackage, 'walkthrough'>>;

interface Opened extends CodeParts {
  review: Review;
  refTo: RefTo;
}

function partsOf(parts: Partial<Walkthrough>, rest: Rest = {}): Opened {
  const reviewPackage = packageOf(parts, rest);
  const { walkthrough } = reviewPackage;
  const review = reviewOf(reviewPackage);

  return {
    ...codeParts(walkthrough, codeFiles(reviewPackage, review)),
    review,
    refTo: codeRefs(review.stories, walkthrough),
  };
}

function rangeOn(side: Side, filePath = FILE): (startLine: number, endLine: number) => CodeRange {
  return (startLine, endLine) => ({ side, filePath, startLine, endLine });
}

const before = rangeOn(Side.base);
const after = rangeOn(Side.head);

function onBothSides(startLine: number, endLine: number): CodeRange[] {
  return [before(startLine, endLine), after(startLine, endLine)];
}

function rangesOf(symbol: SymbolId, ...ranges: CodeRange[]): SymbolRanges {
  return { symbol, ranges };
}

/** The text of each run of each file, the way a reviewer would read it. */
function shown(parts: readonly CodePart[]): [string, string[]][] {
  return parts.map(({ file, runs }) => [
    file.filePath,
    runs.map(({ first, last }) =>
      Array.from({ length: last - first + 1 }, (_, index) => file.rows[first + index]?.text).join(
        ' ',
      ),
    ),
  ]);
}

interface Situation {
  sources?: FileCode[];
  changes?: SymbolChange[];
  ranges: SymbolRanges[];
}

/** What is shown of a changed name, or of the removed code when `isOldCode`. */
function shownOf(
  symbol: SymbolId,
  { sources = [], changes = [], ranges }: Situation,
  isOldCode = false,
): [string, string[]][] {
  const [first, ...rest] = changes;
  const stories =
    first === undefined ? [] : [story(first, ...rest.map((change) => fullStep(change, 1)))];
  const { ofCode, refTo } = partsOf({ stories, symbolRanges: ranges }, { sources });

  return shown(ofCode(refTo(symbol, { isOldCode })));
}

describe('the code of a piece', () => {
  it.each([
    { change: 'modified', piece: modified },
    { change: 'given another signature', piece: signatureChanged },
  ])(
    'is all of it on both sides, with the lines that were removed and added, when it was $change',
    ({ piece }) => {
      const { source, hunk } = markedFile(FILE, [' top', '-pay {', '+pay new {', ' }', ' end']);

      expect(
        shownOf(pay, {
          sources: [source],
          changes: [piece(pay, hunk(2, 2)), modified(symbolAt(FILE, 'other'), hunk(1, 1))],
          ranges: [rangesOf(pay, ...onBothSides(2, 3))],
        }),
      ).toEqual([[FILE, ['pay { pay new { }']]]);
    },
  );

  it('is where it was and where it is now when it moved within its file', () => {
    const { source, hunk } = markedFile(FILE, ['-pay', '-}', ' a', ' b', '+pay', '+!', '+}']);

    expect(
      shownOf(pay, {
        sources: [source],
        changes: [modified(pay, hunk(0, 1), hunk(4, 6))],
        ranges: [rangesOf(pay, before(1, 2), after(3, 5))],
      }),
    ).toEqual([[FILE, ['pay }', 'pay ! }']]]);
  });

  it.each([
    { change: 'added', marked: [' a', '+pay', ' b'], piece: added, side: Side.head },
    { change: 'removed', marked: [' a', '-pay', ' b'], piece: removed, side: Side.base },
  ])('is only on its own side when it was $change', ({ marked, piece, side }) => {
    const { source, hunk } = markedFile(FILE, marked);

    expect(
      shownOf(pay, {
        sources: [source],
        changes: [piece(pay, hunk(1, 1))],
        ranges: [rangesOf(pay, rangeOn(side)(2, 2))],
      }),
    ).toEqual([[FILE, ['pay']]]);
  });

  it('is the new code or the old code for a name that was removed and added again', () => {
    const { source, hunk } = markedFile(FILE, ['-old', '-old', ' a', '+new']);
    const situation = {
      sources: [source],
      changes: [added(pay, hunk(3, 3)), removed(pay, hunk(0, 1))],
      ranges: [rangesOf(pay, before(1, 2), after(2, 2))],
    };

    expect(shownOf(pay, situation)).toEqual([[FILE, ['new']]]);
    expect(shownOf(pay, situation, true)).toEqual([[FILE, ['old old']]]);
  });

  it('has the old lines of a renamed file under its new path', () => {
    const { source, hunk } = markedFile(FILE, [' a', '-old', '+new'], {
      oldFilePath: 'src/was.ts',
    });
    const wasIn = rangeOn(Side.base, 'src/was.ts');

    expect(
      shownOf(pay, {
        sources: [source],
        changes: [{ ...modified(pay, hunk(1, 2)), oldFilePath: 'src/was.ts' }],
        ranges: [rangesOf(pay, wasIn(1, 2), after(2, 2))],
      }),
    ).toEqual([[FILE, ['a old new']]]);
  });

  it('is in every place where it is written: declared twice, or in several files', () => {
    const { source, hunk } = markedFile(FILE, [' pay {', '+x', ' a', ' pay {', ' y']);
    const page = symbolAt('src/page.ts', 'Page.<template>');
    const files = ['src/a.html', 'src/b.html'].map((path) => markedFile(path, ['+one', ' two']));

    expect(
      shownOf(pay, {
        sources: [source],
        changes: [modified(pay, hunk(1, 1))],
        ranges: [rangesOf(pay, before(1, 1), before(3, 4), after(1, 2), after(4, 5))],
      }),
    ).toEqual([[FILE, ['pay { x', 'pay { y']]]);
    expect(
      shownOf(page, {
        sources: files.map((file) => file.source),
        changes: [modified(page, ...files.map((file) => file.hunk(0, 0)))],
        ranges: [
          rangesOf(
            page,
            rangeOn(Side.base, 'src/a.html')(1, 1),
            rangeOn(Side.base, 'src/b.html')(1, 1),
            rangeOn(Side.head, 'src/a.html')(1, 2),
            rangeOn(Side.head, 'src/b.html')(1, 2),
          ),
        ],
      }),
    ).toEqual([
      ['src/a.html', ['one two']],
      ['src/b.html', ['one two']],
    ]);
  });

  it('starts with the files the new code is in', () => {
    const page = symbolAt('src/page.ts', 'Page.<template>');
    const files = [markedFile('src/a.html', [' a']), markedFile('src/b.html', [' b'])];

    expect(
      shownOf(page, {
        sources: files.map(({ source }) => source),
        changes: [modified(page)],
        ranges: [
          rangesOf(
            page,
            rangeOn(Side.base, 'src/a.html')(1, 1),
            rangeOn(Side.head, 'src/b.html')(1, 1),
          ),
        ],
      }),
    ).toEqual([
      ['src/b.html', ['b']],
      ['src/a.html', ['a']],
    ]);
  });

  it('has its own changed lines also next to its declaration, or without one', () => {
    const { source, hunk } = markedFile(FILE, [' pay', '+new', '+', ' a', ' b', '+run()']);
    const topLevel = symbolAt(FILE, '<module>');

    expect(
      shownOf(pay, {
        sources: [source],
        changes: [modified(pay, hunk(1, 2)), modified(topLevel, hunk(5, 5))],
        ranges: [rangesOf(pay, before(1, 1), after(1, 2))],
      }),
    ).toEqual([[FILE, ['pay new ']]]);
    expect(
      shownOf(topLevel, {
        sources: [source],
        changes: [modified(topLevel, hunk(5, 5)), modified(pay, hunk(1, 2))],
        ranges: [rangesOf(topLevel)],
      }),
    ).toEqual([[FILE, ['run()']]]);
  });

  it('is there for a piece with no changed line of its own', () => {
    const { source, hunk } = markedFile(FILE, [' class {', '+method', ' }']);
    const method = symbolAt(FILE, 'pay.method');

    expect(
      shownOf(pay, {
        sources: [source],
        changes: [modified(pay), added(method, hunk(1, 1))],
        ranges: [rangesOf(pay, before(1, 2), after(1, 3))],
      }),
    ).toEqual([[FILE, ['class { method }']]]);
  });

  it('is just its file when no line of it is known', () => {
    const { source } = markedFile(FILE, [' a']);

    expect(shownOf(pay, { sources: [source], ranges: [rangesOf(pay)] })).toEqual([[FILE, []]]);
    expect(shownOf(pay, { ranges: [] })).toEqual([]);
  });
});

describe('unchanged code', () => {
  const { source, hunk } = markedFile(FILE, ['-was', ' a', ' is', '+b']);
  const reason = MechanicalReason.outsideDeclarations;

  it.each([
    { where: 'as it is in the new code', ranges: [before(1, 1), after(2, 2)], text: 'is' },
    { where: 'as it was when only the old code has it', ranges: [before(1, 1)], text: 'was' },
  ])('is shown $where', ({ ranges, text }) => {
    const parts = {
      mechanicalChanges: [{ repoId: REPO, filePath: FILE, reason, hunks: [hunk()] }],
      context: { symbols: [unchanged(pay, 1)], edges: [], frontier: [] },
      symbolRanges: [rangesOf(pay, ...ranges)],
    };
    const { ofCode, refTo } = partsOf(parts, { sources: [source] });

    expect(shown(ofCode(refTo(pay)))).toEqual([[FILE, [text]]]);
  });

  it('is shown as it was when the new text is not in the package', () => {
    const sources = [{ ...source, head: { filePath: FILE, leftOut: LeftOutReason.tooLarge } }];
    const { ofCode, refTo } = partsOf(
      {
        context: { symbols: [unchanged(pay, 1)], edges: [], frontier: [] },
        symbolRanges: [rangesOf(pay, before(2, 2), after(1, 1))],
      },
      { sources },
    );

    expect(shown(ofCode(refTo(pay)))).toEqual([[FILE, ['a']]]);
  });

  it('has both sides when it is in a changed file that no story shows', () => {
    const generated = markedFile(FILE, ['-old', '+new', ' end']);
    const { ofCode, refTo } = partsOf(
      {
        mechanicalChanges: [{ repoId: REPO, filePath: FILE, reason: MechanicalReason.generated }],
        symbolRanges: [rangesOf(pay, ...onBothSides(1, 1))],
      },
      {
        sources: [generated.source],
        setAside: [
          {
            repoId: REPO,
            filePath: FILE,
            status: FileDiffStatus.modified,
            hunks: [generated.hunk()],
          },
        ],
      },
    );

    expect(shown(ofCode(refTo(pay)))).toEqual([[FILE, ['old new']]]);
  });
});

describe('code whose text is not in the package', () => {
  it('has its changed lines all the same, and the reason', () => {
    const { hunk } = markedFile(FILE, [' a', '-old', '+new', ' b', ' c']);
    const leftOut = { filePath: FILE, leftOut: LeftOutReason.tooLarge };
    const parts = {
      stories: [story(modified(pay, hunk(1, 3)))],
      symbolRanges: [rangesOf(pay, ...onBothSides(1, 4))],
    };
    const rest = { sources: [{ repoId: REPO, base: leftOut, head: leftOut }] };
    const { ofCode, refTo } = partsOf(parts, rest);
    const found = ofCode(refTo(pay));

    expect(shown(found)).toEqual([[FILE, ['old new b']]]);
    expect(found[0]?.file.limits).toEqual([
      { kind: LimitKind.oldText, reason: LeftOutReason.tooLarge },
      { kind: LimitKind.newText, reason: LeftOutReason.tooLarge },
    ]);
  });
});

describe('a change that fits nowhere', () => {
  it('has its code too', () => {
    const { source, hunk } = markedFile(FILE, [' pay {', '+new', ' }', ' end']);
    const parts = {
      unclassifiedChanges: [modified(pay, hunk(1, 1))],
      symbolRanges: [rangesOf(pay, before(1, 2), after(1, 3))],
    };
    const { ofChange, review } = partsOf(parts, { sources: [source] });

    expect(review.unplaced.map((change) => shown(ofChange(change)))).toEqual([
      [[FILE, ['pay { new }']]],
    ]);
  });
});

describe('a set-aside file', () => {
  const marked = [' 1', ' 2', ' 3', ' 4', '-5', '+5', ' 6', ' 7', ' 8', ' 9', '+10', '+11'];
  const { source, hunk } = markedFile(FILE, marked);

  function entry(...hunks: DiffHunk[]): SetAsideFile {
    return { repoId: REPO, filePath: FILE, status: FileDiffStatus.modified, hunks };
  }

  it('has its own changed lines and three lines around them', () => {
    const reason = MechanicalReason.formattingOnly;
    const { ofEntry } = partsOf(
      {
        stories: [story(modified(pay, hunk(10, 10)))],
        mechanicalChanges: [{ repoId: REPO, filePath: FILE, reason, hunks: [hunk(4, 5)] }],
      },
      { sources: [source], setAside: [entry(hunk())] },
    );

    expect(shown(ofEntry(SetAsideKind.formattingOnly, FILE))).toEqual([
      [FILE, ['2 3 4 5 5 6 7 8']],
    ]);
    expect(shown(ofEntry(SetAsideKind.unnamed, FILE))).toEqual([[FILE, ['8 9 10 11']]]);
    expect(ofEntry(SetAsideKind.formattingOnly, 'src/other.ts')).toEqual([]);
  });

  it('has one run where the lines around two changes meet', () => {
    const { ofEntry } = partsOf({}, { sources: [source], setAside: [entry(hunk())] });

    expect(shown(ofEntry(SetAsideKind.unnamed, FILE))).toEqual([
      [FILE, ['2 3 4 5 5 6 7 8 9 10 11']],
    ]);
  });

  it('stops at the start and at the end of the file', () => {
    const short = markedFile(FILE, ['+1', ' 2']);
    const { ofEntry } = partsOf({}, { sources: [short.source], setAside: [entry(short.hunk())] });

    expect(shown(ofEntry(SetAsideKind.unnamed, FILE))).toEqual([[FILE, ['1 2']]]);
  });

  it('does not reach past lines that are not in the package', () => {
    const [first, second] = [hunk(3, 5), { ...hunk(9, 11), oldStart: 30, newStart: 30 }];
    const reason = MechanicalReason.formattingOnly;
    const { ofEntry } = partsOf(
      { mechanicalChanges: [{ repoId: REPO, filePath: FILE, reason, hunks: [first] }] },
      { setAside: [entry(first, second)] },
    );

    expect(shown(ofEntry(SetAsideKind.formattingOnly, FILE))).toEqual([[FILE, ['4 5 5']]]);
    expect(shown(ofEntry(SetAsideKind.unnamed, FILE))).toEqual([[FILE, ['9 10 11']]]);
  });

  it('has no line when it was only renamed, or when its content was left out', () => {
    const { ofEntry } = partsOf(
      {
        mechanicalChanges: [
          { repoId: REPO, filePath: FILE, reason: MechanicalReason.renameOrMove },
          { repoId: REPO, filePath: 'big.ts', reason: MechanicalReason.generated },
        ],
      },
      {
        setAside: [
          { ...entry(), oldFilePath: 'src/was.ts' },
          {
            repoId: REPO,
            filePath: 'big.ts',
            status: FileDiffStatus.modified,
            leftOut: LeftOutReason.tooLarge,
          },
        ],
      },
    );

    expect(shown(ofEntry(SetAsideKind.renameOrMove, FILE))).toEqual([[FILE, []]]);
    expect(shown(ofEntry(SetAsideKind.generated, 'big.ts'))).toEqual([['big.ts', []]]);
  });
});
