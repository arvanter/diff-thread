import { describe, expect, it } from 'vitest';
import {
  litGroups,
  pickedEnds,
  type LitGroups,
  type PickedEnds,
  type ReachedLine as LitLine,
} from '../../../src/map/boxes/lit-groups.js';
import { cardLinks } from '../../../src/model/card-links.js';
import {
  fileGroups,
  type FileGroup,
  type GroupFile,
  type GroupSpot,
} from '../../../src/model/file-groups.js';
import {
  fileLinks,
  groupLinks,
  type FileLink,
  type GroupLink,
} from '../../../src/model/group-links.js';
import { LinkWay } from '../../../src/model/link-way.js';
import { PickedKind, type PickedLinks } from '../../../src/model/paths.js';
import type { PlacedCode } from '../../../src/model/placed-code.js';
import { codeReach, type ReachedTogether } from '../../../src/model/reach.js';
import { madeUpChange } from '../../helpers/made-up-change.js';
import { mapByFolderChange } from '../../helpers/map-by-folder-change.js';

const nameOf = ({ node }: PlacedCode): string => node.code.symbol.qualifiedName;

interface Boxes {
  /** Named by their files, such as `ab` for `a.ts` and `b.ts`. */
  boxOf: (name: string) => FileGroup;
  fileOf: (name: string) => GroupFile;
  lineOf: (first: string, second: string) => GroupLink;
  /** Between two files of one box. */
  lineInBox: (first: string, second: string) => FileLink;
  /** `a` for a file, `ab` for a box, `a/one` for a card. */
  pick: (name: string) => LitGroups;
  /** Code without a card. */
  pickBeside: (name: string) => LitGroups;
  /** `one > two` for a link between two pieces, also without a card. */
  linkOf: (text: string) => PickedLinks;
}

function found<T>(item: T | undefined): T {
  if (item === undefined) {
    throw new Error('Not in this change.');
  }

  return item;
}

function boxesOf(boxes: readonly string[], cards: readonly string[], ...links: string[]): Boxes {
  const change = madeUpChange(cards, ...links);
  const reachOf = codeReach(change.codes, change.connections);
  const codesIn = (file: string): PlacedCode[] =>
    change.codes.filter(({ filePath }) => filePath === `src/${file}.ts`);
  const files = new Map(
    boxes.flatMap((name) =>
      name.split('').map((file): [string, GroupFile] => [
        file,
        {
          path: `src/${file}.ts`,
          cards: codesIn(file),
          lines: { added: 0, removed: 0 },
          cardsWithWarning: 0,
          isRemoved: false,
          isUnchanged: false,
        },
      ]),
    ),
  );
  const fileOf = (name: string): GroupFile => found(files.get(name));
  const groups = new Map(
    boxes.map((name): [string, FileGroup] => [
      name,
      { files: name.split('').map(fileOf), cards: name.split('').flatMap(codesIn) },
    ]),
  );
  const boxOf = (name: string): FileGroup => found(groups.get(name));
  const lines = groupLinks([...groups.values()], change.links);

  return {
    boxOf,
    fileOf,
    lineOf: (first, second) =>
      found(lines.find((line) => line.first === boxOf(first) && line.second === boxOf(second))),
    lineInBox: (first, second) =>
      found(
        [...groups.values()]
          .flatMap((group) => fileLinks(group, change.links))
          .find((line) => line.first === fileOf(first) && line.second === fileOf(second)),
      ),
    pick: (name) => {
      const [file = '', card] = name.split('/');
      const isBox = groups.has(name) && name.length > 1;
      const group = isBox ? boxOf(name) : boxOf(found(boxes.find((box) => box.includes(file))));
      const picked = isBox
        ? group.cards
        : codesIn(file).filter((code) => card === undefined || nameOf(code) === card);

      return litGroups(
        reachOf(picked.map(({ node }) => node.code)),
        isBox ? { group } : { group, file: fileOf(file) },
      );
    },
    pickBeside: (name) =>
      litGroups(
        reachOf(
          change.connections
            .flatMap(({ from, to }) => [from, to])
            .filter(({ symbol }) => symbol.qualifiedName === name),
        ),
        undefined,
      ),
    linkOf: (text) => {
      const { from, to } = found(
        change.connections.find(
          (one) => `${one.from.symbol.qualifiedName} > ${one.to.symbol.qualifiedName}` === text,
        ),
      );

      return { kind: PickedKind.link, from, to };
    },
  };
}

const direct = (way: ReachedTogether['way'], furtherOn = 0): ReachedTogether => ({
  way,
  steps: 1,
  furtherOn,
});

describe('a file and a box beside a pick', () => {
  it('go both ways with a piece that comes in and one that goes out', () => {
    const { pick, fileOf, boxOf } = boxesOf(
      ['a', 'bc'],
      ['a/pick', 'b/user', 'b/used', 'c/other'],
      'b/user > a/pick',
      'a/pick > b/used',
    );
    const lit = pick('a');

    expect(lit.ofFile(fileOf('b'))).toEqual(direct('both'));
    expect(lit.ofFile(fileOf('c'))).toBeUndefined();
    expect(lit.ofBox(boxOf('bc'))).toEqual(direct('both'));
  });

  it('are lit in full with one direct piece among many that are further on', () => {
    const { pick, boxOf } = boxesOf(
      ['a', 'b'],
      ['a/pick', 'b/one', 'b/two', 'b/three'],
      'b/one > a/pick',
      'b/two > b/one',
      'b/three > b/two',
    );

    expect(pick('a').ofBox(boxOf('b'))).toEqual(direct('in', 2));
  });

  it('say how many are further on where none is direct, and the least number of steps', () => {
    const { pick, boxOf, fileOf } = boxesOf(
      ['a', 'b', 'cd'],
      ['a/pick', 'b/one', 'c/two', 'd/three'],
      'a/pick > b/one',
      'b/one > c/two',
      'c/two > d/three',
    );
    const lit = pick('a');

    expect(lit.ofBox(boxOf('cd'))).toEqual({ way: 'out', steps: 2, furtherOn: 2 });
    expect(lit.ofFile(fileOf('d'))).toEqual({ way: 'out', steps: 3, furtherOn: 1 });
  });

  it('show nothing where the pick is, but the other files of that box do', () => {
    const { pick, boxOf, fileOf } = boxesOf(
      ['ab', 'c'],
      ['a/pick', 'a/beside', 'b/user', 'c/used'],
      'b/user > a/pick',
      'a/beside > a/pick',
      'a/pick > c/used',
    );
    const lit = pick('a/pick');

    expect(lit.ofBox(boxOf('ab'))).toBeUndefined();
    expect(lit.ofFile(fileOf('a'))).toBeUndefined();
    expect(lit.ofFile(fileOf('b'))).toEqual(direct('in'));
    expect(lit.ofFile(fileOf('c'))).toEqual(direct('out'));
  });

  it('show nothing in a box that is picked as a whole', () => {
    const { pick, boxOf, fileOf } = boxesOf(
      ['ab', 'c'],
      ['a/one', 'b/two', 'c/used'],
      'a/one > b/two',
      'b/two > c/used',
    );
    const lit = pick('ab');

    expect(lit.ofBox(boxOf('ab'))).toBeUndefined();
    expect(['a', 'b'].map((name) => lit.ofFile(fileOf(name)))).toEqual([undefined, undefined]);
    expect(lit.ofFile(fileOf('c'))).toEqual(direct('out'));
  });

  it('are all shown when code without a card is picked, which is in no box', () => {
    const { pickBeside, boxOf } = boxesOf(
      ['a', 'b'],
      ['a/user', 'b/used'],
      'a/user > none/x',
      'none/x > b/used',
    );
    const lit = pickBeside('x');

    expect(lit.ofBox(boxOf('a'))).toEqual(direct('in'));
    expect(lit.ofBox(boxOf('b'))).toEqual(direct('out'));
  });
});

describe('a line beside a pick', () => {
  it('is lit by its direct links alone, and counts and points by them', () => {
    const { pick, lineOf } = boxesOf(
      ['a', 'b'],
      ['a/pick', 'a/other', 'b/user', 'b/far'],
      'b/user > a/pick',
      'a/other > b/user',
      'b/far > b/user',
      'b/far > a/other',
    );

    expect(pick('a/pick').ofLine(lineOf('a', 'b'))).toEqual<LitLine>({
      way: 'in',
      isFurther: false,
      links: 1,
      isFirstUsed: true,
      isSecondUsed: false,
      users: 1,
      used: 0,
    });
  });

  it('points only at the box that its direct links use', () => {
    const { pick, lineOf } = boxesOf(
      ['a', 'b'],
      ['a/pick', 'a/far', 'b/used'],
      'a/pick > b/used',
      'b/used > a/far',
    );

    expect(pick('a/pick').ofLine(lineOf('a', 'b'))).toMatchObject({
      way: 'out',
      links: 1,
      isFirstUsed: false,
      isSecondUsed: true,
    });
  });

  it('points only the way of its direct links, when the others go the other way', () => {
    const { pick, lineOf } = boxesOf(
      ['a', 'b'],
      ['a/pick', 'a/next', 'b/user', 'b/below'],
      'b/user > a/pick',
      'a/pick > a/next',
      'a/next > b/below',
    );

    expect(pick('a/pick').ofLine(lineOf('a', 'b'))).toEqual({
      way: LinkWay.in,
      isFurther: false,
      links: 1,
      isFirstUsed: true,
      isSecondUsed: false,
      users: 1,
      used: 0,
    });
  });

  it('counts a piece with two links once, and both links for how wide it is', () => {
    const { pick, lineOf } = boxesOf(
      ['a', 'b'],
      ['a/one', 'a/two', 'b/user', 'b/used'],
      'b/user > a/one',
      'b/user > a/two',
      'a/one > b/used',
    );

    expect(pick('a').ofLine(lineOf('a', 'b'))).toEqual<LitLine>({
      way: 'both',
      isFurther: false,
      links: 3,
      isFirstUsed: true,
      isSecondUsed: true,
      users: 1,
      used: 1,
    });
  });

  it('counts the pieces at the other end, also when the pick is in the second box', () => {
    const { pick, lineOf } = boxesOf(
      ['a', 'b'],
      ['a/one', 'a/two', 'b/pick'],
      'a/one > b/pick',
      'a/two > b/pick',
      'b/pick > a/two',
    );

    expect(pick('b').ofLine(lineOf('a', 'b'))).toMatchObject({
      way: 'both',
      links: 3,
      users: 2,
      used: 1,
    });
  });

  it('has no numbers further on, and shows only the links that take part', () => {
    const { pick, lineOf } = boxesOf(
      ['a', 'b', 'c'],
      ['a/pick', 'b/user', 'b/besides', 'c/far', 'c/other'],
      'b/user > a/pick',
      'c/far > b/user',
      'b/besides > c/other',
    );

    expect(pick('a').ofLine(lineOf('b', 'c'))).toEqual<LitLine>({
      way: 'in',
      isFurther: true,
      links: 1,
      isFirstUsed: true,
      isSecondUsed: false,
    });
  });

  it('shows nothing when none of its links takes part', () => {
    const { pick, lineOf } = boxesOf(
      ['a', 'b', 'c'],
      ['a/pick', 'b/user', 'b/besides', 'c/other'],
      'b/user > a/pick',
      'b/besides > c/other',
    );

    expect(pick('a').ofLine(lineOf('b', 'c'))).toBeUndefined();
  });
});

describe('a card beside a pick', () => {
  it('is reached directly, further on, both ways, or not at all, each for itself', () => {
    const { pick, fileOf } = boxesOf(
      ['ab'],
      ['a/pick', 'a/user', 'a/far', 'a/both', 'b/used', 'b/other'],
      'a/user > a/pick',
      'a/far > a/user',
      'a/both > a/pick',
      'a/pick > a/both',
      'a/pick > b/used',
    );
    const { ofCard } = pick('a/pick');
    const reached = ['a', 'b']
      .flatMap((name) => fileOf(name).cards)
      .map((card) => [nameOf(card), ofCard(card)?.way, ofCard(card)?.steps]);

    expect(reached).toEqual([
      ['pick', undefined, undefined],
      ['user', 'in', 1],
      ['far', 'in', 2],
      ['both', 'both', 1],
      ['used', 'out', 1],
      ['other', undefined, undefined],
    ]);
  });
});

describe('a line between two files of a box', () => {
  it('counts its links in both directions, as one between two boxes', () => {
    const { pick, lineInBox } = boxesOf(
      ['abc'],
      ['a/one', 'a/two', 'b/user', 'b/used', 'c/far'],
      'b/user > a/one',
      'b/user > a/two',
      'a/one > b/used',
      'c/far > b/user',
    );
    const lit = pick('a');

    expect(lit.ofLine(lineInBox('a', 'b'))).toEqual<LitLine>({
      way: 'both',
      isFurther: false,
      links: 3,
      isFirstUsed: true,
      isSecondUsed: true,
      users: 1,
      used: 1,
    });
    expect([lineInBox('a', 'b'), lineInBox('b', 'c')].map(lit.stepsTo)).toEqual([1, 2]);
    expect(lit.ofLine(lineInBox('b', 'c'))).toMatchObject({ way: 'in', isFurther: true });
  });

  it('is picked only for a link of its own, also when both files hold an end of others', () => {
    const { lineOf, lineInBox, linkOf } = boxesOf(
      ['ab', 'c'],
      ['a/one', 'b/two', 'b/three', 'c/four'],
      'a/one > c/four',
      'b/two > c/four',
      'a/one > b/two',
      'b/three > a/one',
    );
    const [between, inside] = [lineOf('ab', 'c'), lineInBox('a', 'b')];
    const pickedBy = (picked: PickedLinks): boolean[] =>
      [between, inside].map(pickedEnds(picked).isPicked);

    expect(pickedBy({ kind: PickedKind.groups, line: between })).toEqual([true, false]);
    expect(pickedBy({ kind: PickedKind.groups, line: inside })).toEqual([false, true]);
    expect(pickedBy(linkOf('one > two'))).toEqual([false, true]);
    expect(
      pickedBy({ kind: PickedKind.groups, line: inside, only: found(inside.toFirst[0]) }),
    ).toEqual([false, true]);
  });
});

describe('how many steps away a line is', () => {
  it('is one for a line with a direct link, whatever else it stands for', () => {
    const { pick, lineOf } = boxesOf(
      ['a', 'b'],
      ['a/pick', 'a/other', 'b/user', 'b/far'],
      'b/user > a/pick',
      'a/other > b/user',
      'b/far > a/other',
    );

    expect(pick('a/pick').stepsTo(lineOf('a', 'b'))).toBe(1);
  });

  it('is three between two users that are two and three steps away', () => {
    const { pick, lineOf } = boxesOf(
      ['a', 'b', 'c', 'd'],
      ['a/pick', 'b/user', 'c/two', 'd/three'],
      'b/user > a/pick',
      'c/two > b/user',
      'd/three > c/two',
    );
    const lit = pick('a');

    expect(lit.stepsTo(lineOf('b', 'c'))).toBe(2);
    expect(lit.stepsTo(lineOf('c', 'd'))).toBe(3);
  });

  it('is the least of its links, and none when no link takes part', () => {
    const { pick, lineOf } = boxesOf(
      ['a', 'b', 'c', 'd'],
      ['a/pick', 'b/user', 'b/next', 'c/far', 'c/near', 'd/other'],
      'b/user > a/pick',
      'b/next > b/user',
      'c/far > b/next',
      'c/near > b/user',
      'b/user > d/other',
    );
    const lit = pick('a');

    expect(lit.stepsTo(lineOf('b', 'c'))).toBe(2);
    expect(lit.stepsTo(lineOf('b', 'd'))).toBeUndefined();
  });
});

describe('a picked line', () => {
  interface Names {
    boxes: string[];
    lines: [string, string][];
  }

  const shownBy = (
    { isEnd, isPicked }: PickedEnds,
    { boxOf, fileOf, lineOf }: Boxes,
    { boxes, lines }: Names,
  ): string[] => [
    ...boxes.filter((name) => isEnd(boxOf(name))).map((name) => `box ${name}`),
    ...boxes
      .flatMap((name) => name.split(''))
      .filter((name) => isEnd(fileOf(name)))
      .map((name) => `file ${name}`),
    ...lines.filter((ends) => isPicked(lineOf(...ends))).map((ends) => ends.join(' – ')),
  ];

  const change = boxesOf(
    ['ab', 'cd', 'ef'],
    ['a/one', 'b/two', 'c/three', 'd/four', 'e/five', 'f/six'],
    'a/one > c/three',
    'd/four > a/one',
    'b/two > none/x',
    'none/x > c/three',
    'a/one > b/two',
    'c/three > e/five',
    'a/one > e/five',
  );
  const line = change.lineOf('ab', 'cd');

  const shownFor = (picked: PickedLinks): string[] =>
    shownBy(pickedEnds(picked), change, {
      boxes: ['ab', 'cd', 'ef'],
      lines: [
        ['ab', 'cd'],
        ['cd', 'ef'],
        ['ab', 'ef'],
      ],
    });

  it('has its two boxes and the files with the code of all its links as its ends', () => {
    expect(shownFor({ kind: PickedKind.groups, line })).toEqual([
      'box ab',
      'box cd',
      'file a',
      'file b',
      'file c',
      'file d',
      'ab – cd',
    ]);
  });

  it('leaves out a file without the code of one of its links', () => {
    expect(shownFor({ kind: PickedKind.groups, line: change.lineOf('cd', 'ef') })).toEqual([
      'box cd',
      'box ef',
      'file c',
      'file e',
      'cd – ef',
    ]);
  });

  it('has only the files of the link that is meant, also of one through other code', () => {
    const only = (link: GroupLink['toFirst'][number] | undefined): string[] =>
      shownFor({ kind: PickedKind.groups, line, only: found(link) });

    expect(line.toSecond.map(({ isThrough }) => isThrough)).toEqual([false, true]);
    expect(only(line.toSecond[1])).toEqual(['box ab', 'box cd', 'file b', 'file c', 'ab – cd']);
    expect(only(line.toFirst[0])).toEqual(['box ab', 'box cd', 'file a', 'file d', 'ab – cd']);
  });

  it('is that between the two boxes of a single link', () => {
    expect(shownFor(change.linkOf('four > one'))).toEqual([
      'box ab',
      'box cd',
      'file a',
      'file d',
      'ab – cd',
    ]);
  });

  it('is none for a link inside a box', () => {
    expect(shownFor(change.linkOf('one > two'))).toEqual(['box ab', 'file a', 'file b']);
  });

  it('is none for a link inside a file', () => {
    const inFile = boxesOf(
      ['a', 'b'],
      ['a/one', 'a/two', 'b/three'],
      'a/one > a/two',
      'a/two > b/three',
    );

    expect(
      shownBy(pickedEnds(inFile.linkOf('one > two')), inFile, {
        boxes: ['a', 'b'],
        lines: [['a', 'b']],
      }),
    ).toEqual(['box a', 'file a']);
  });

  it('is none for a link to code without a card, and that end shows nothing', () => {
    expect(shownFor(change.linkOf('two > x'))).toEqual(['box ab', 'file b']);
  });
});

describe('the lines of the change that brought the map by folder', () => {
  const { codes, connections } = mapByFolderChange();
  const reachOf = codeReach(codes, connections);
  const links = cardLinks(codes, connections);
  const groups = fileGroups(codes, links);
  const lines = groupLinks(groups, links);
  const titleOf = ({ namedAfter }: FileGroup): string =>
    namedAfter === undefined ? 'on their own' : nameOf(namedAfter);

  const linesWith = (
    picked: readonly PlacedCode[],
    spot: GroupSpot | { group: FileGroup },
  ): (LitLine & { ends: string })[] => {
    const { ofLine } = litGroups(reachOf(picked.map(({ node }) => node.code)), spot);

    return lines.flatMap((line) => {
      const lit = ofLine(line);

      return lit === undefined
        ? []
        : [{ ...lit, ends: `${titleOf(line.first)} – ${titleOf(line.second)}` }];
    });
  };

  it('are 8 lit ones for the box `Folder`, and their numbers add up to its 38 and 19', () => {
    const group = found(groups.find((one) => titleOf(one) === 'Folder'));
    const lit = linesWith(group.cards, { group }).filter(({ isFurther }) => !isFurther);

    expect(lit).toHaveLength(8);
    expect(lit.reduce((sum, { users = 0 }) => sum + users, 0)).toBe(38);
    expect(lit.reduce((sum, { used = 0 }) => sum + used, 0)).toBe(19);
  });

  it('are 4 lit ones and 5 further on for the card `PageMemory`', () => {
    const card = found(codes.find((code) => nameOf(code) === 'PageMemory'));
    const group = found(groups.find(({ cards }) => cards.includes(card)));
    const file = found(group.files.find(({ cards }) => cards.includes(card)));
    const all = linesWith([card], { group, file });
    const further = all.filter(({ isFurther }) => isFurther);
    const wayOf = (one: string, other: string): string | undefined =>
      further.find(({ ends }) => ends === `${one} – ${other}` || ends === `${other} – ${one}`)?.way;

    expect(all.length - further.length).toBe(4);
    expect(further).toHaveLength(5);
    expect(wayOf('MapByFolder', 'MapState')).toBe('in');
    expect(wayOf('PickedKind', 'MapState')).toBe('both');
  });
});
