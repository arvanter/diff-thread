import {
  FrontierReason,
  MechanicalReason,
  UnresolvedReason,
  type EdgeUses,
  type FrontierEntry,
  type ReviewPackage,
  type SymbolId,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { nameInWords, type WordsNamesAndPaths } from '../../src/text/code-words.js';
import { layoutOf } from '../../src/map/layout.js';
import { pathOnMap } from '../../src/map/path-on-map.js';
import { pathWords } from '../../src/map/path-words.js';
import type { LinkedCards } from '../../src/model/card-links.js';
import type { CodeRef } from '../../src/model/code-refs.js';
import type { FileGroup } from '../../src/model/file-groups.js';
import type { GroupLink } from '../../src/model/group-links.js';
import { PickedKind, type Picked } from '../../src/model/paths.js';
import { reviewOf, type Review } from '../../src/model/review.js';
import {
  REPO,
  fullStep,
  gap,
  modified,
  packageOf,
  sharedStep,
  story,
  symbolAt,
  symbolIn,
  unchanged,
  useAt,
} from '../helpers/review-package.js';
import { linksBetween } from '../helpers/linked.js';
import { linkedFiles } from '../helpers/linked-files.js';

const at = (name: string): SymbolId => symbolAt(`src/${name}.ts`, name);

const linked = linksBetween(at);

const missing = (from: string): EdgeUses => ({
  edge: gap(at(from), 'x()', UnresolvedReason.noSymbol),
  uses: [useAt(3)],
});

const stopAt = (name: string, hiddenCallers?: number): FrontierEntry => ({
  symbol: at(name),
  line: 1,
  reasons: [hiddenCallers === undefined ? FrontierReason.depthLimit : FrontierReason.callerCap],
  ...(hiddenCallers === undefined ? {} : { hiddenCallers }),
});

interface Situation {
  edgeUses: EdgeUses[];
  frontier?: FrontierEntry[];
  isGenerated?: boolean;
  isLogInStory?: boolean;
}

function changeWith({
  edgeUses,
  frontier = [],
  isGenerated = false,
  isLogInStory = false,
}: Situation): ReviewPackage {
  const last = {
    ...fullStep(modified(at('send')), 1),
    ...(isLogInStory ? { via: [at('log')] } : {}),
  };

  return packageOf({
    stories: [
      story(
        modified(at('main')),
        fullStep(modified(at('page')), 1),
        sharedStep(at('money'), 1),
        last,
      ),
      story(modified(at('money'))),
    ],
    edgeUses,
    context: { symbols: [unchanged(at('log'), 3)], edges: [], frontier },
    mechanicalChanges: isGenerated
      ? [{ repoId: REPO, filePath: 'src/log.ts', reason: MechanicalReason.generated }]
      : [],
  });
}

function wordsOf(title: WordsNamesAndPaths): string {
  return title
    .map((part) => {
      if (typeof part === 'string') {
        return part;
      }

      return 'path' in part ? `[${part.path}]` : nameInWords(part);
    })
    .join('');
}

function wordsFor(situation: Situation, pick: (review: Review) => Picked): string {
  const review = reviewOf(changeWith(situation));
  const layout = layoutOf(review.trees, {
    isOpen: () => true,
    ofCard: () => ({ width: 200, height: 40 }),
    ofClosed: () => ({ width: 300, height: 80 }),
  });
  const picked = pick(review);
  const path = review.pathOf(picked);

  const { title, about } = pathWords({ picked, path, onMap: pathOnMap(layout, path) });

  return `${wordsOf(title)}: ${about}`;
}

function codeNamed({ trees }: Review, name: string): CodeRef {
  const node = trees
    .flatMap(({ nodes }) => nodes)
    .find(({ code }) => code.symbol.qualifiedName === name);

  if (node === undefined) {
    throw new Error(`${name} has no card.`);
  }

  return node.code;
}

const code =
  (name: string) =>
  (review: Review): Picked => ({ kind: PickedKind.code, code: codeNamed(review, name) });

const link =
  (from: string, to: string) =>
  (review: Review): Picked => ({
    kind: PickedKind.link,
    from: codeNamed(review, from),
    to: codeNamed(review, to),
  });

describe('what the page says about a path', () => {
  it('is whose it is, and how many pieces are on it in how many stories', () => {
    const edgeUses = linked('main > page', 'page > money', 'main > send');

    expect(wordsFor({ edgeUses }, code('page'))).toBe(
      'Path of page: 3 changed pieces of code, in 2 stories.',
    );
    expect(wordsFor({ edgeUses }, code('send'))).toBe(
      'Path of send: 2 changed pieces of code, in story 1.',
    );
  });

  it('counts unchanged code apart, and says when it has no card', () => {
    const edgeUses = linked('main > log', 'log > send');

    expect(wordsFor({ edgeUses, isLogInStory: true }, code('send'))).toBe(
      'Path of send: 2 changed and 1 unchanged piece of code, in story 1.',
    );
    expect(wordsFor({ edgeUses }, code('send'))).toBe(
      'Path of send: 2 changed and 1 unchanged piece of code, in story 1. 1 of them has no card on the map.',
    );
  });

  it('doesn’t call code unchanged when its file changed', () => {
    const edgeUses = linked('main > log', 'log > send');

    expect(wordsFor({ edgeUses, isLogInStory: true, isGenerated: true }, code('send'))).toBe(
      'Path of send: 2 changed and 1 other piece of code, in story 1.',
    );
  });

  it('is that nothing else is on it, as far as the page knows', () => {
    expect(wordsFor({ edgeUses: [] }, code('send'))).toBe(
      'Path of send: nothing else that changed was found on it.',
    );
  });

  it('says so of a piece of code only, not of a story or a link with one piece', () => {
    const edgeUses = linked('money > money');

    expect(
      wordsFor({ edgeUses }, ({ stories: [, second] }) => {
        if (second === undefined) {
          throw new Error('There is no second story.');
        }

        return { kind: PickedKind.story, story: second };
      }),
    ).toBe('Path of story 2: 1 changed piece of code, in story 2.');
    expect(wordsFor({ edgeUses }, link('money', 'money'))).toBe(
      'money references money: 1 changed piece of code, in story 2.',
    );
  });

  it('is of a story, a link or a circle as well', () => {
    const edgeUses = linked('main > page', 'page > main', 'page > money');

    expect(
      wordsFor({ edgeUses }, ({ stories: [first] }) => {
        if (first === undefined) {
          throw new Error('There is no story.');
        }

        return { kind: PickedKind.story, story: first };
      }),
    ).toBe('Path of story 1: 4 changed pieces of code, in 2 stories.');
    expect(wordsFor({ edgeUses }, link('page', 'money'))).toBe(
      'page references money: 2 changed pieces of code, in 2 stories.',
    );
    expect(
      wordsFor({ edgeUses }, (review) => ({
        kind: PickedKind.circle,
        circle: ['main', 'page', 'main'].map((name) => codeNamed(review, name)),
      })),
    ).toBe('Circular dependency main → page → main: 2 changed pieces of code, in story 1.');
  });

  it('is that some of its links are gone', () => {
    const edgeUses = linked('main > page', 'page - money', 'money - send');

    expect(wordsFor({ edgeUses }, code('page'))).toBe(
      'Path of page: 4 changed pieces of code, in 2 stories. 2 of its links are only in the old code.',
    );
    expect(wordsFor({ edgeUses }, link('money', 'send'))).toBe(
      'money referenced send in the old code: 2 changed pieces of code, in 2 stories.',
    );
  });

  it('is so of one old link too, unless that link is what is followed', () => {
    const edgeUses = linked('main - page');

    expect(wordsFor({ edgeUses }, code('page'))).toBe(
      'Path of page: 2 changed pieces of code, in story 1. 1 of its links is only in the old code.',
    );
    expect(wordsFor({ edgeUses }, link('main', 'page'))).toBe(
      'main referenced page in the old code: 2 changed pieces of code, in story 1.',
    );
  });

  it('says of a link itself whether it is an old one, whatever the links behind it are', () => {
    const edgeUses = linked('main - log', 'log > send');
    const onMap = { isLogInStory: true };

    expect(wordsFor({ edgeUses, ...onMap }, link('main', 'log'))).toBe(
      'main referenced log in the old code: 2 changed and 1 unchanged piece of code, in story 1. 1 of its links is only in the old code.',
    );
    expect(wordsFor({ edgeUses, ...onMap }, link('log', 'send'))).toBe(
      'log references send: 2 changed and 1 unchanged piece of code, in story 1. 1 of its links is only in the old code.',
    );
  });

  it('is that it may be longer, at gaps and at code whose links were not all loaded', () => {
    const edgeUses = [...linked('main > page', 'page > money'), missing('page'), missing('money')];
    const frontier = [stopAt('main', 4)];

    expect(wordsFor({ edgeUses, frontier }, code('page'))).toBe(
      'Path of page: 3 changed pieces of code, in 2 stories. It may be longer: 2 pieces have a gap, and at 1 piece not all links were loaded.',
    );
    expect(wordsFor({ edgeUses: [missing('send')] }, code('send'))).toBe(
      'Path of send: nothing else that changed was found on it. It may be longer: 1 piece has a gap.',
    );
  });

  it('is so for unchanged code around it too, behind which nothing changed was found', () => {
    const edgeUses = linked('main > send', 'send > log');

    expect(wordsFor({ edgeUses, frontier: [stopAt('log')] }, code('send'))).toBe(
      'Path of send: 2 changed pieces of code, in story 1. It may be longer: at 1 piece not all links were loaded.',
    );
  });
});

describe('what the page says about the links between two folders', () => {
  const between =
    (from: string, to: string) =>
    ({ folderLevels }: Review): Picked => {
      const use = folderLevels
        .at(-1)
        ?.folders.flatMap(({ uses }) => uses)
        .find((found) => found.from.path === from && found.to.path === to);

      if (use === undefined) {
        throw new Error(`${from} doesn’t use ${to}.`);
      }

      return { kind: PickedKind.folders, from, to, links: use.links };
    };

  const inFolders = (...links: string[]): Review => {
    const paths = ['src/a/one', 'src/a/two', 'src/b/three', 'four'];

    return reviewOf(
      packageOf({
        stories: paths.map((path) => story(modified(symbolIn(path)))),
        edgeUses: linksBetween(symbolIn)(...links),
      }),
    );
  };

  const wordsAbout = (review: Review, picked: Picked): string => {
    const { title, about } = pathWords({
      picked,
      path: review.pathOf(picked),
      onMap: { withoutCard: 0, lines: [] },
    });

    return `${wordsOf(title)}: ${about}`;
  };

  it('is how many there are, with both paths, and what is at their ends', () => {
    const review = inFolders('src/a/one > src/b/three', 'src/a/two > src/b/three');

    expect(wordsAbout(review, between('src/a', 'src/b')(review))).toBe(
      '2 links from [src/a] to [src/b]: 3 changed pieces of code, in 3 stories.',
    );
  });

  it('names the top folder in words of the page', () => {
    const review = inFolders('src/a/one > four', 'four > src/b/three');

    expect(wordsAbout(review, between('src/a', '')(review))).toBe(
      '1 link from [src/a] to the top folder: 2 changed pieces of code, in 2 stories.',
    );
    expect(wordsAbout(review, between('', 'src/b')(review))).toBe(
      '1 link from the top folder to [src/b]: 2 changed pieces of code, in 2 stories.',
    );
  });

  it.each([
    { filesOnlyAt: ['from'], which: 'the first folder' },
    { filesOnlyAt: ['to'], which: 'the second folder' },
    { filesOnlyAt: ['from', 'to'], which: 'both folders' },
  ] as const)(
    'says when the files further in are not meant, in $which',
    ({ filesOnlyAt, which }) => {
      const review = inFolders('src/a/one > src/b/three');
      const picked = between('src/a', 'src/b')(review);

      expect(wordsAbout(review, Object.assign(picked, { filesOnlyAt }))).toBe(
        `1 link from [src/a] to [src/b]: 2 changed pieces of code, in 2 stories. Only the files directly in ${which} are meant, not those further in.`,
      );
    },
  );

  it('says once that only the old code had them', () => {
    const [old, some] = [
      inFolders('src/a/one - src/b/three', 'src/a/two - src/b/three'),
      inFolders('src/a/one - src/b/three', 'src/a/two > src/b/three'),
    ];

    expect(wordsAbout(old, between('src/a', 'src/b')(old))).toBe(
      '2 old links from [src/a] to [src/b]: 3 changed pieces of code, in 3 stories.',
    );
    expect(wordsAbout(some, between('src/a', 'src/b')(some))).toBe(
      '2 links from [src/a] to [src/b]: 3 changed pieces of code, in 3 stories. 1 of its links is only in the old code.',
    );
  });
});

describe('what the page says about the path of a box, a file and a line', () => {
  const inBoxes = (...links: string[]): Review => reviewOf(linkedFiles(['a', 'b', 'c'], ...links));

  const wordsAbout = (review: Review, picked: Picked): string => {
    const { title, about } = pathWords({
      picked,
      path: review.pathOf(picked),
      onMap: { withoutCard: 0, lines: [] },
    });

    return `${wordsOf(title)}: ${about}`;
  };

  const groupAt = ({ groupedFiles: { groups } }: Review, index: number): FileGroup => {
    const group = groups.at(index);

    if (group === undefined) {
      throw new Error('There is no such box.');
    }

    return group;
  };

  const lineIn = ({ groupedFiles: { links } }: Review): GroupLink => {
    const [line] = links;

    if (line === undefined) {
      throw new Error('There is no line.');
    }

    return line;
  };

  it('names the box, or says that its files are on their own', () => {
    const review = inBoxes('a/a1 > b/b1');

    expect(wordsAbout(review, { kind: PickedKind.group, group: groupAt(review, 0) })).toBe(
      'Path of the box a1: 4 changed pieces of code, in story 1.',
    );
    expect(wordsAbout(review, { kind: PickedKind.group, group: groupAt(review, -1) })).toBe(
      'Path of the files on their own: nothing else that changed was found on it.',
    );
  });

  it('names the file by the last part of its path', () => {
    const review = inBoxes('a/a1 > b/b1');
    const [linked, alone] = [groupAt(review, 0), groupAt(review, -1)].map(({ files }) => files[0]);

    if (linked === undefined || alone === undefined) {
      throw new Error('There is no file.');
    }

    expect(wordsAbout(review, { kind: PickedKind.file, file: linked })).toBe(
      'Path of [a.ts]: 4 changed pieces of code, in story 1.',
    );
    expect(wordsAbout(review, { kind: PickedKind.file, file: alone })).toBe(
      'Path of [c.ts]: nothing else that changed was found on it.',
    );
  });

  it('says how many links a line has, and not how many steps their ways have', () => {
    const [one, some] = [
      inBoxes('a/a1 > x/x', 'x/x > b/b1'),
      inBoxes('a/a1 > x/x', 'x/x > b/b1', 'b/b2 - a/a1'),
    ];

    expect(wordsAbout(one, { kind: PickedKind.groups, line: lineIn(one) })).toBe(
      '1 link between a1 and b1: 2 changed and 1 unchanged piece of code, in story 1.',
    );
    expect(wordsAbout(some, { kind: PickedKind.groups, line: lineIn(some) })).toBe(
      '2 links between a1 and b1: 3 changed and 1 unchanged piece of code, in story 1. 1 of its links is only in the old code.',
    );
  });

  it('counts the old links of a line, and not the steps of their ways', () => {
    const review = inBoxes('a/a1 - x/x', 'x/x - b/b1');

    expect(wordsAbout(review, { kind: PickedKind.groups, line: lineIn(review) })).toBe(
      '1 link between a1 and b1: 2 changed and 1 unchanged piece of code, in story 1. 1 of its links is only in the old code.',
    );
  });

  it('says of a link that the new code has only through other code which part is old', () => {
    const review = inBoxes('a/a1 - b/b1', 'a/a1 > x/x', 'x/x > b/b1');
    const line = lineIn(review);
    const [only] = line.toSecond;

    if (only === undefined) {
      throw new Error('There is no link.');
    }

    expect(wordsAbout(review, { kind: PickedKind.groups, line, only })).toBe(
      'a1 references b1: 2 changed and 1 unchanged piece of code, in story 1. 1 of its links is only in the old code.',
    );
    expect(wordsAbout(review, { kind: PickedKind.groups, line })).toBe(
      '1 link between a1 and b1: 2 changed and 1 unchanged piece of code, in story 1.',
    );
  });

  it('names the two pieces when one link of a line is meant, as for that link', () => {
    const review = inBoxes('a/a1 > b/b1', 'b/b2 - a/a2', 'a/a2 - x/x', 'x/x > b/b1');
    const line = lineIn(review);
    const wordsOfOnly = (only: LinkedCards): string =>
      wordsAbout(review, { kind: PickedKind.groups, line, only });

    expect(line.toSecond.map(wordsOfOnly)).toEqual([
      'a1 references b1: 2 changed pieces of code, in story 1.',
      'a2 referenced b1 in the old code: 2 changed and 1 unchanged piece of code, in story 1. 1 of its links is only in the old code.',
    ]);
    expect(line.toFirst.map(wordsOfOnly)).toEqual([
      'b2 referenced a2 in the old code: 2 changed pieces of code, in story 1.',
    ]);
  });
});
