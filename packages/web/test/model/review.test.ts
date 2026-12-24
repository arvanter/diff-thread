import { FactKind, UnresolvedReason } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { countGaps } from '../../src/model/gaps.js';
import type { Place } from '../../src/model/places.js';
import { reviewOf } from '../../src/model/review.js';
import { SetAsideKind, type SetAsideGroup } from '../../src/model/set-aside.js';
import type { Piece } from '../../src/model/stories.js';
import { FIXTURE_NAMES, textOfFixture, walkthroughOfFixture } from '../helpers/fixtures.js';
import {
  fullStep,
  gap,
  hunkOf,
  modified,
  packageOf,
  sharedStep,
  story,
  symbolAt,
  useAt,
} from '../helpers/review-package.js';

const FILE = 'src/a.ts';
const pay = symbolAt(FILE, 'pay');
const refund = symbolAt(FILE, 'refund');

describe('reviewOf', () => {
  it('names the refs and commits compared and counts the pieces and lines of the stories, each once', () => {
    const { metadata } = packageOf().walkthrough;
    const review = reviewOf(
      packageOf({
        stories: [
          story(modified(pay, hunkOf(FILE, 3, 1)), sharedStep(refund, 1)),
          story(modified(refund, hunkOf(FILE, 4, 2)), fullStep(modified(symbolAt(FILE, 'x')), 1)),
        ],
        mechanicalChanges: [],
      }),
    );

    expect(review).toMatchObject({
      base: { ref: metadata.baseRef, commit: metadata.baseCommit },
      head: { ref: metadata.headRef, commit: metadata.headCommit },
      pieceCount: 3,
      lines: { added: 7, removed: 3 },
    });
    expect(review.stories.map(({ number }) => number)).toEqual([1, 2]);
  });

  it('holds the facts, the gaps, the warnings of the run, the changes that fit nowhere and what is set aside', () => {
    const { metadata } = packageOf().walkthrough;
    const review = reviewOf(
      packageOf({
        stories: [story(modified(pay))],
        facts: [{ kind: FactKind.gap, symbol: pay }],
        edgeUses: [{ edge: gap(pay, 'x', UnresolvedReason.noSymbol), uses: [useAt(3)] }],
        unclassifiedChanges: [{ ...modified(refund, hunkOf(FILE, 1, 0)) }],
        testChanges: [{ attached: false, repoId: pay.repoId, filePath: 'a.test.ts' }],
        metadata: { ...metadata, warnings: ['2 package imports did not resolve'] },
      }),
    );

    expect(review.facts.find(({ kind }) => kind === FactKind.gap)?.found).toHaveLength(1);
    expect(countGaps(review.gaps)).toBe(1);
    expect(review.runWarnings).toEqual(['2 package imports did not resolve']);
    expect(review.unplaced).toMatchObject([
      { change: { symbol: refund }, place: { filePath: FILE, line: 10 }, lines: { added: 1 } },
    ]);
    expect(review.setAside.map(({ kind }) => kind)).toEqual([SetAsideKind.tests]);
  });
});

function inWords({ filePath, line, isOldCode }: Place): string {
  return `${filePath}${line === undefined ? '' : `:${String(line)}`}${isOldCode ? ' in the old code' : ''}`;
}

function textLineOf({ change, place }: Piece): string {
  const ownLine = change.hunks.length === 0 ? ', no changed line of its own' : '';

  return `${change.symbol.qualifiedName} (${change.kind}, ${change.change}) ${inWords(place)}${ownLine}`;
}

function linesUnder(heading: string, text: string): string[] {
  const part = text.split('\n\n').find((section) => section.startsWith(`${heading} (`)) ?? '';

  return part
    .split('\n')
    .slice(1)
    .map((line) => line.trim());
}

function setAsideLines({ entries, kind }: SetAsideGroup): string[] {
  return entries.map(({ filePath, oldFilePath, storyNumbers }) => {
    const from = oldFilePath === undefined ? '' : `, from ${oldFilePath}`;
    const rest = `(the rest of this file is in story ${storyNumbers.join(', ')})`;

    return `${filePath}: ${kind}${from}${storyNumbers.length === 0 ? '' : ` ${rest}`}`;
  });
}

function testLines({ entries }: SetAsideGroup): string[] {
  return entries.map(({ filePath, tests = [] }) => {
    const tested = tests.map(({ symbol }) => `${symbol.qualifiedName} (${symbol.filePath})`);

    return `${filePath} tests ${tested.length === 0 ? 'no changed code' : tested.join(', ')}`;
  });
}

describe('reviewOf a fixture', () => {
  it.each(FIXTURE_NAMES)('names every piece and place of %s as the text output does', (name) => {
    const walkthrough = walkthroughOfFixture(name);
    const text = textOfFixture(name);
    const shown = text
      .slice(text.indexOf('\n\nStories'), text.indexOf('\n\nMechanical changes'))
      .split('\n')
      .filter((line) => /^ {2}.* \([a-z-]+, [a-z-]+\) /.test(line))
      .map((line) => line.trim().replace(/, via .*$/, ''));
    const review = reviewOf({ walkthrough, sources: [], setAside: [] });

    expect(review.stories.flatMap(({ pieces }) => pieces.map(textLineOf))).toEqual(shown);
    expect(countGaps(review.gaps)).toBe(walkthrough.unresolvedEdges.length);
    expect(review.facts.reduce((sum, { found }) => sum + found.length, 0)).toBe(
      walkthrough.facts.length,
    );
  });

  it.each(FIXTURE_NAMES)('sets the files of %s aside as the text output does', (name) => {
    const text = textOfFixture(name);
    const mechanical = linesUnder('Mechanical changes', text).map((line) =>
      line.replace(/ (?:old )?lines? [\d, -]+(?:; old lines? [\d, -]+)?(?=: )/, ''),
    );
    const review = reviewOf({ walkthrough: walkthroughOfFixture(name), sources: [], setAside: [] });
    const tests = review.setAside.filter(({ kind }) => kind === SetAsideKind.tests);
    const others = review.setAside.filter(({ kind }) => kind !== SetAsideKind.tests);

    expect(tests.flatMap(testLines)).toEqual(linesUnder('Test changes', text));
    expect(others.flatMap(setAsideLines)).toEqual(
      Object.values(SetAsideKind).flatMap((kind) =>
        mechanical.filter((line) => line.includes(`: ${kind}`)),
      ),
    );
    expect(others.flatMap(setAsideLines)).toHaveLength(mechanical.length);
  });
});
