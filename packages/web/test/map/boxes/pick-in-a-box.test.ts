import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LineState } from '../../../src/map/boxes/box-line.js';
import { titleStripHeight } from '../../../src/map/boxes/box-sizes.js';
import type { GroupLayout } from '../../../src/map/boxes/group-layout.js';
import { openLayouts } from '../../../src/map/boxes/open-layouts.js';
import {
  pickOnGroups,
  plainLine,
  type LineOnMap,
  type PickOnGroups,
  type PickSources,
} from '../../../src/map/boxes/pick-on-groups.js';
import { CardMode } from '../../../src/map/card-text.js';
import { boxFurtherRight } from '../../../src/map/drawn-map.js';
import type { Box } from '../../../src/map/layout.js';
import { MapKind } from '../../../src/map/map-state.js';
import { usesInWords, wordsOnLines } from '../../../src/map/pick/line-words.js';
import { cardLinks, userCounts } from '../../../src/model/card-links.js';
import { fileGroups, groupSpots, type FileGroup } from '../../../src/model/file-groups.js';
import { groupLinks } from '../../../src/model/group-links.js';
import { LinkWay } from '../../../src/model/link-way.js';
import { PickedKind, type Picked } from '../../../src/model/paths.js';
import { codeReach } from '../../../src/model/reach.js';
import { plainWords } from '../../../src/text/code-words.js';
import { FrameState, type FrameLook } from '../../../src/ui/frame.js';
import { found } from '../../helpers/found.js';
import {
  LAYOUT,
  REVIEW,
  SOURCES,
  boxOf,
  codeOf,
  fileOf,
  letterOf,
  lineIn,
  nameOf,
  placed,
  type BoxName,
} from '../../helpers/opened-boxes.js';
import { mapByFolderChange } from '../../helpers/map-by-folder-change.js';

vi.mock('../../../src/map/pick/line-words.js', { spy: true });

beforeEach(() => {
  vi.clearAllMocks();
});

const pickedAs = (picked: Picked): PickOnGroups => found(pickOnGroups(SOURCES, LAYOUT, picked));

/** Such as `in 1` for what uses the pick itself. */
const lookInWords = (look: FrameLook): string =>
  look.state === FrameState.lit ? `${look.way} ${String(look.steps)}` : look.state;

const lineInWords = ({ look, strength }: LineOnMap): string =>
  `${look?.state ?? 'plain'}${look && 'way' in look ? ` ${look.way}` : ''}, ${strength}`;

interface Shown {
  box: string;
  files: Record<string, string>;
  cards: Record<string, string>;
  lines: Record<string, string>;
}

function shownIn(name: BoxName, pick: PickOnGroups): Shown {
  const { group, lines = [] } = placed(name);
  const { look, lookOfFile, lookOfCard, lookOfLine } = pick.looksOf(group);

  return {
    box: lookInWords(look),
    files: Object.fromEntries(
      group.files.map((file) => [letterOf(file), lookInWords(lookOfFile(file))]),
    ),
    cards: Object.fromEntries(
      group.files
        .flatMap(({ cards }) => cards)
        .map((card) => [nameOf(card), lookInWords(lookOfCard(card))]),
    ),
    lines: Object.fromEntries(
      lines.map((line) => [
        `${letterOf(line.link.first)} – ${letterOf(line.link.second)}`,
        lineInWords(lookOfLine(line)),
      ]),
    ),
  };
}

/** Without the cards, which a closed box doesn't show. */
function shownInClosed(pick: PickOnGroups): Omit<Shown, 'cards'> {
  const { cards: _cards, ...shown } = shownIn('fg', pick);

  return shown;
}

const linesBetween = (pick: PickOnGroups): string[] =>
  LAYOUT.lines.map(
    (line) =>
      `${line.link.first.files.map(letterOf).join('')} – ${line.link.second.files
        .map(letterOf)
        .join('')}: ${lineInWords(pick.lookOfLine(line))}`,
  );

const DIMMED = 'dimmed, faint';

describe('a card that is picked in an opened box', () => {
  const pick = pickedAs({ kind: PickedKind.code, code: codeOf('a/pick') });

  it('is picked alone, with its file and its box around it, and all else each for itself', () => {
    expect(shownIn('abch', pick)).toEqual<Shown>({
      box: 'around',
      files: { a: 'around', b: 'in 1', c: 'in 2', h: 'dimmed' },
      cards: {
        'a/pick': 'picked',
        'a/near': 'out 1',
        'a/far': 'out 2',
        'a/none': 'dimmed',
        'b/user': 'in 1',
        'c/far': 'in 2',
        'c/other': 'dimmed',
        'h/one': 'dimmed',
      },
      lines: { 'a – b': 'lit in, full', 'b – c': 'further in, further', 'c – h': DIMMED },
    });
  });

  it('shows in another opened box what is linked with it, and no line there in full', () => {
    expect(shownIn('dei', pick)).toEqual<Shown>({
      box: 'out 1',
      files: { d: 'out 1', e: 'out 2', i: 'dimmed' },
      cards: {
        'd/used': 'out 1',
        'e/below': 'out 2',
        'e/other': 'dimmed',
        'i/lone': 'dimmed',
      },
      lines: { 'd – e': 'further out, further', 'e – i': DIMMED },
    });
  });

  it('shows in a closed box and between the boxes what it did before', () => {
    expect(shownInClosed(pick)).toEqual({
      box: 'in 1',
      files: { f: 'in 1', g: 'dimmed' },
      lines: {},
    });
    expect(linesBetween(pick)).toEqual(['abch – dei: lit out, full', 'abch – fg: lit in, full']);
  });
});

describe('a card that is picked in a closed box', () => {
  const pick = pickedAs({ kind: PickedKind.code, code: codeOf('f/user') });

  it('is picked alone, on its square, with its file and its box around it', () => {
    expect(shownInClosed(pick)).toEqual({
      box: 'around',
      files: { f: 'around', g: 'out 1' },
      lines: {},
    });
  });

  it('lights each file and each card of an opened box for itself, and no line in full', () => {
    expect(shownIn('abch', pick)).toEqual<Shown>({
      box: 'out 1',
      files: { a: 'out 1', b: 'dimmed', c: 'dimmed', h: 'dimmed' },
      cards: {
        'a/pick': 'out 1',
        'a/near': 'out 2',
        'a/far': 'out 3',
        'a/none': 'dimmed',
        'b/user': 'dimmed',
        'c/far': 'dimmed',
        'c/other': 'dimmed',
        'h/one': 'dimmed',
      },
      lines: { 'a – b': DIMMED, 'b – c': DIMMED, 'c – h': DIMMED },
    });
    expect(shownIn('dei', pick).lines).toEqual({
      'd – e': 'further out, further',
      'e – i': DIMMED,
    });
  });
});

describe('a file that is picked in an opened box', () => {
  const pick = pickedAs({ kind: PickedKind.file, file: fileOf('a') });

  it('is picked, with its own cards as before, and all others each for itself', () => {
    expect(shownIn('abch', pick)).toEqual<Shown>({
      box: 'around',
      files: { a: 'picked', b: 'in 1', c: 'in 2', h: 'dimmed' },
      cards: {
        'a/pick': 'plain',
        'a/near': 'plain',
        'a/far': 'plain',
        'a/none': 'plain',
        'b/user': 'in 1',
        'c/far': 'in 2',
        'c/other': 'dimmed',
        'h/one': 'dimmed',
      },
      lines: { 'a – b': 'lit in, full', 'b – c': 'further in, further', 'c – h': DIMMED },
    });
  });
});

describe('an opened box that is picked', () => {
  const pick = pickedAs({ kind: PickedKind.group, group: boxOf('abch') });

  it('leaves its files, its cards and its lines as before', () => {
    const { box, files, cards, lines } = shownIn('abch', pick);

    expect(box).toBe('picked');
    expect(new Set(Object.values(files))).toEqual(new Set(['plain']));
    expect(new Set(Object.values(cards))).toEqual(new Set(['plain']));
    expect(new Set(Object.values(lines))).toEqual(new Set(['dimmed, full']));
  });

  it('takes from its lines only the red of the old code', () => {
    const old = lineIn('abch', 'ch');

    expect(old.link.isOldUse).toBe(true);
    expect(pick.looksOf(boxOf('abch')).lookOfLine(old)).toEqual({
      ...plainLine(old),
      look: { state: LineState.dimmed },
    });
  });

  it('lights the other opened box as a pick in another box does', () => {
    expect(shownIn('dei', pick)).toMatchObject({
      box: 'out 1',
      files: { d: 'out 1', e: 'out 1', i: 'out 2' },
      cards: { 'd/used': 'out 1', 'e/other': 'out 1', 'e/below': 'out 2', 'i/lone': 'out 2' },
      lines: { 'd – e': 'further out, further', 'e – i': 'further out, further' },
    });
  });
});

describe('a line or a link that is picked', () => {
  const endsIn = (name: BoxName, pick: PickOnGroups): Shown => {
    const { box, ...parts } = shownIn(name, pick);
    const [files, cards, lines] = [parts.files, parts.cards, parts.lines].map((looks) =>
      Object.fromEntries(Object.entries(looks).filter(([, look]) => !look.startsWith('dimmed'))),
    );

    return { box, files: files ?? {}, cards: cards ?? {}, lines: lines ?? {} };
  };

  it('has its ends in both opened boxes, and lights no line there', () => {
    const line = found(LAYOUT.lines[0]).link;
    const pick = pickedAs({ kind: PickedKind.groups, line });

    expect(endsIn('abch', pick)).toEqual<Shown>({
      box: 'end',
      files: { a: 'end', h: 'end' },
      cards: { 'a/pick': 'end', 'h/one': 'end' },
      lines: {},
    });
    expect(endsIn('dei', pick)).toEqual<Shown>({
      box: 'end',
      files: { d: 'end', e: 'end' },
      cards: { 'd/used': 'end', 'e/other': 'end' },
      lines: {},
    });
    expect(shownInClosed(pick).box).toBe('dimmed');
    expect(linesBetween(pick)).toEqual(['abch – dei: picked, full', `abch – fg: ${DIMMED}`]);
  });

  it('is the line between two files of an opened box, with its cards', () => {
    const { link: line } = lineIn('abch', 'ab');
    const ends: Shown = {
      box: 'end',
      files: { a: 'end', b: 'end' },
      cards: { 'a/pick': 'end', 'b/user': 'end' },
      lines: { 'a – b': 'picked, full' },
    };

    for (const picked of [
      { kind: PickedKind.groups, line },
      { kind: PickedKind.link, from: codeOf('b/user'), to: codeOf('a/pick') },
    ]) {
      const pick = pickedAs(picked);

      expect(endsIn('abch', pick)).toEqual(ends);
      expect(shownIn('dei', pick).box).toBe('dimmed');
      expect(linesBetween(pick)).toEqual([`abch – dei: ${DIMMED}`, `abch – fg: ${DIMMED}`]);
    }
  });

  it('goes by the paths of its two files, and is found in their box', () => {
    const { link: line } = lineIn('abch', 'ab');
    const { label } = pickedAs({ kind: PickedKind.groups, line });

    expect(plainWords(label)).toBe('src/a.ts and src/b.ts, 1 link');
    expect(boxFurtherRight({ kind: MapKind.group, layout: LAYOUT }, line)).toEqual({
      group: boxOf('abch'),
    });
  });

  it('is no line for a link between two cards of one file', () => {
    const pick = pickedAs({
      kind: PickedKind.link,
      from: codeOf('a/pick'),
      to: codeOf('a/near'),
    });

    expect(endsIn('abch', pick)).toEqual<Shown>({
      box: 'end',
      files: { a: 'end' },
      cards: { 'a/pick': 'end', 'a/near': 'end' },
      lines: {},
    });
    expect(linesBetween(pick)).toEqual([`abch – dei: ${DIMMED}`, `abch – fg: ${DIMMED}`]);
  });
});

describe('code without a card that is picked', () => {
  const withoutCard = found(
    REVIEW.reachOf([codeOf('h/one')]).passed.find(({ way }) => way === LinkWay.out),
  ).code;
  const pick = pickedAs({ kind: PickedKind.code, code: withoutCard });

  it('lights each file and each card of an opened box for itself, and no line in full', () => {
    expect(shownIn('abch', pick)).toEqual<Shown>({
      box: 'in 1',
      files: { a: 'dimmed', b: 'dimmed', c: 'in 2', h: 'in 1' },
      cards: {
        'a/pick': 'dimmed',
        'a/near': 'dimmed',
        'a/far': 'dimmed',
        'a/none': 'dimmed',
        'b/user': 'dimmed',
        'c/far': 'dimmed',
        'c/other': 'in 2',
        'h/one': 'in 1',
      },
      lines: { 'a – b': DIMMED, 'b – c': DIMMED, 'c – h': 'further in, further' },
    });
    expect(shownIn('dei', pick).lines).toEqual({
      'd – e': DIMMED,
      'e – i': 'further out, further',
    });
    expect(shownInClosed(pick).box).toBe('dimmed');
  });
});

describe('the words on the lines of an opened box', () => {
  const { codes, connections } = mapByFolderChange();
  const cards = cardLinks(codes, connections);
  const groups = fileGroups(codes, cards);
  const grouped = { groups, links: groupLinks(groups, cards), spotOf: groupSpots(groups) };
  const sources: PickSources = {
    trees: [{ ...found(REVIEW.trees[0]), nodes: codes.map(({ node }) => node), others: [] }],
    groupedFiles: grouped,
    reachOf: codeReach(codes, connections),
    details: { notesOn: () => ({ facts: [], gaps: [] }), connection: () => undefined },
  };
  const folder = found(
    groups.find(({ namedAfter }) => namedAfter?.node.code.symbol.qualifiedName === 'Folder'),
  );
  const usersOf = userCounts(cards);
  const mostUsed = found([...folder.cards].sort((one, other) => usersOf(other) - usersOf(one))[0]);
  const picked: Picked = { kind: PickedKind.code, code: mostUsed.node.code };
  const layoutWith = openLayouts(grouped, cards);
  const opened = layoutWith(CardMode.compact, new Set([folder]));
  const box = found(opened.groups.find(({ group }) => group === folder));

  const meet = (one: Box, other: Box): boolean =>
    one.x < other.x + other.width &&
    other.x < one.x + one.width &&
    one.y < other.y + other.height &&
    other.y < one.y + one.height;

  const pickOn = (layout: GroupLayout): PickOnGroups =>
    found(pickOnGroups(sources, layout, picked));

  it('are there for each that is lit in full, clear of the files, the title and each other', () => {
    const pick = pickOn(opened);
    const { words, lookOfLine } = pick.looksOf(folder);
    const inFull = found(box.lines).filter(
      (line) => lookOfLine(line).look?.state === LineState.lit,
    );
    const title = { x: 0, y: 0, width: box.width, height: titleStripHeight(folder) };

    expect(inFull.length).toBeGreaterThan(1);
    expect(words).toHaveLength(inFull.length);
    expect(pick.isWithoutSomeWords).toBe(false);

    for (const [index, each] of words.entries()) {
      const others = [title, ...box.files, ...words.slice(index + 1)];

      expect(others.filter((other) => meet(each, other))).toEqual([]);
      expect(each.x).toBeGreaterThanOrEqual(0);
      expect(each.y).toBeGreaterThanOrEqual(0);
      expect(each.x + each.width).toBeLessThanOrEqual(box.width);
      expect(each.y + each.height).toBeLessThanOrEqual(box.height);
    }
  });

  it('stay off the frame of the box, and may come up to it', () => {
    pickOn(opened);

    const areas = found(vi.mocked(wordsOnLines).mock.calls[1])[0].boxes.slice(box.files.length);
    const { width, height } = box;
    const isTaken = (x: number, y: number): boolean =>
      areas.some((area) => meet(area, { x, y, width: 1, height: 1 }));
    const [middle, low] = [width / 2, height - 20];

    expect([isTaken(1, low), isTaken(width - 2, low), isTaken(middle, height - 2)]).toEqual([
      true,
      true,
      true,
    ]);
    expect([isTaken(2, low), isTaken(width - 3, low), isTaken(middle, height - 3)]).toEqual([
      false,
      false,
      false,
    ]);
  });

  it('are looked for apart from those of the map, each with an equal part of the limit', () => {
    pickOn(opened);

    const [ofMap, ofBox, ...more] = vi.mocked(wordsOnLines).mock.calls.map(([asked]) => asked);

    expect(ofMap?.boxes).toBe(opened.groups);
    expect(ofBox?.lit.length).toBeGreaterThan(1);
    expect([ofMap?.limit, ofBox?.limit]).toEqual([2 ** 19, 2 ** 19]);
    expect(more).toEqual([]);
  });

  it('take nothing from a map with closed boxes, which has the words of today', () => {
    const closed = layoutWith(CardMode.compact);
    const pick = pickOn(closed);
    const numberOf = (group: FileGroup): number => groups.indexOf(group);
    const standings = closed.lines.map((line) => ({
      points: line.points,
      boxes: [numberOf(line.link.first), numberOf(line.link.second)] as const,
      standing: pick.standingOf(line.link),
    }));
    const isLit = ({ standing }: (typeof standings)[number]): boolean =>
      standing?.look.state === FrameState.lit && standing.look.steps === 1;

    expect(vi.mocked(wordsOnLines).mock.calls.map(([asked]) => asked.limit)).toEqual([2 ** 20]);
    expect(pick.words.length).toBeGreaterThan(0);
    expect(groups.flatMap((group) => pick.looksOf(group).words)).toEqual([]);
    expect(pick.words).toEqual(
      wordsOnLines({
        lit: standings.filter(isLit).map(({ points, boxes, standing }) => ({
          points,
          boxes,
          ins: standing?.users ?? 0,
          outs: standing?.used ?? 0,
        })),
        others: standings
          .filter((line) => !isLit(line))
          .map(({ points, standing }) => ({ points, isFurther: standing !== undefined })),
        boxes: closed.groups,
      }).filter(Boolean),
    );
  });
});

describe('a line in an opened box that is too short for its words', () => {
  const short = [
    { x: 100, y: 100 },
    { x: 100, y: 110 },
  ];
  const layout: GroupLayout = {
    ...LAYOUT,
    groups: LAYOUT.groups.map((box) => ({
      ...box,
      ...(box.lines && { lines: box.lines.map((line) => ({ ...line, points: short })) }),
    })),
  };
  const pickOn = (on: GroupLayout, name: string): PickOnGroups =>
    found(pickOnGroups(SOURCES, on, { kind: PickedKind.code, code: codeOf(name) }));

  it('is reported, when it is lit in full', () => {
    expect(pickOn(LAYOUT, 'a/pick').isWithoutSomeWords).toBe(false);
    expect(pickOn(layout, 'a/pick').isWithoutSomeWords).toBe(true);
    expect(pickOn(layout, 'a/pick').looksOf(boxOf('abch')).words).toEqual([]);
    expect(pickOn(layout, 'f/user').isWithoutSomeWords).toBe(false);
  });

  it('says the numbers of its own links', () => {
    const { words } = pickOn(LAYOUT, 'a/pick').looksOf(boxOf('abch'));

    expect(words.map(({ parts }) => parts)).toEqual([usesInWords({ ins: 1, outs: 0 })]);
  });
});
