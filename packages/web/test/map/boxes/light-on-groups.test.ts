import { describe, expect, it } from 'vitest';
import type { Box } from '../../../src/map/layout.js';
import { groupLayouts } from '../../../src/map/boxes/group-layout.js';
import { lightOnGroups } from '../../../src/map/boxes/light-on-groups.js';
import { LineWidth, shapeOf, type Point } from '../../../src/map/boxes/line-shape.js';
import { pickOnGroups } from '../../../src/map/boxes/pick-on-groups.js';
import { CardMode } from '../../../src/map/card-text.js';
import { FrameKind } from '../../../src/map/pick/frame.js';
import type { LineOfLight, Picked as LitPick } from '../../../src/map/pick/light-times.js';
import type { FileGroup, GroupFile } from '../../../src/model/file-groups.js';
import { LinkWay } from '../../../src/model/link-way.js';
import { PickedKind, type Picked } from '../../../src/model/paths.js';
import { reviewOf } from '../../../src/model/review.js';
import { aroundAPick } from '../../helpers/around-a-pick.js';
import { found } from '../../helpers/found.js';
import * as inBoxes from '../../helpers/opened-boxes.js';

const REVIEW = reviewOf(aroundAPick());
const LAYOUT = groupLayouts(REVIEW.groupedFiles)(CardMode.compact);

const isFile =
  (name: string) =>
  ({ path }: GroupFile): boolean =>
    path === `src/${name}.ts`;
const groupOf = (name: string): FileGroup =>
  found(REVIEW.groupedFiles.groups.find(({ files }) => files.some(isFile(name))));
const fileOf = (name: string): GroupFile => found(groupOf(name).files.find(isFile(name)));
const nameOf = ({ x, y }: Box): string | undefined =>
  LAYOUT.groups
    .find((placed) => placed.x === x && placed.y === y)
    ?.group.files[0]?.path.slice('src/'.length, -'.ts'.length);

const lightFor = (picked: Picked): LitPick =>
  found(lightOnGroups(LAYOUT, found(pickOnGroups(REVIEW, LAYOUT, picked))));
const ofBox = (name: string): LitPick => lightFor({ kind: PickedKind.group, group: groupOf(name) });
const ofFile = (name: string): LitPick => lightFor({ kind: PickedKind.file, file: fileOf(name) });

const waysOf = ({ lines }: LitPick): string[] =>
  lines.map(({ ends, way }) => `${String(nameOf(ends.far.place))} ${way}`).sort();

const isAtEdge = ({ x, y }: Point, box: Box): boolean =>
  x >= box.x &&
  x <= box.x + box.width &&
  y >= box.y &&
  y <= box.y + box.height &&
  (x === box.x || x === box.x + box.width || y === box.y || y === box.y + box.height);

const endsWhereItSays = ({ points, isPickAtEnd, ends }: LineOfLight): boolean => {
  const [start, end] = [found(points[0]), found(points.at(-1))];
  const [atPick, far] = isPickAtEnd ? [end, start] : [start, end];

  return isAtEdge(atPick, ends.atPick.place) && isAtEdge(far, ends.far.place);
};

const NAMES = ['p', 'u', 'o', 'b', 't', 'w', 'd', 'z'];

describe('what the light passes over', () => {
  it('goes from the pick to what it uses, comes from what uses it, and does both where both hold', () => {
    expect(waysOf(ofBox('p'))).toEqual(['b both', 'o out', 't out', 'u in']);
    expect(waysOf(ofBox('u'))).toEqual(['p out', 'w in']);
    expect(waysOf(ofBox('o'))).toEqual(['d out', 'p in', 'z in']);
    expect(waysOf(ofBox('b'))).toEqual(['p both']);
  });

  it('knows at which end of each line the pick is, whichever of the two boxes that is', () => {
    const lines = NAMES.flatMap((name) => ofBox(name).lines);

    expect(new Set(lines.map(({ isPickAtEnd }) => isPickAtEnd))).toEqual(new Set([true, false]));
    expect(lines.filter((line) => !endsWhereItSays(line))).toEqual([]);
  });

  it('goes the way of its links on a line that is picked by itself', () => {
    const waysOn = (...ends: string[]): string[] =>
      REVIEW.groupedFiles.links
        .filter(({ first, second }) =>
          ends.every((name) => [first, second].includes(groupOf(name))),
        )
        .flatMap((line) => lightFor({ kind: PickedKind.groups, line }).lines)
        .map(({ way, ends: { atPick, far } }) => {
          const names = [nameOf(atPick.place), nameOf(far.place)];

          return way === LinkWay.both
            ? way
            : (way === LinkWay.out ? names : names.reverse()).join(' to ');
        });

    expect(waysOn('u', 'p')).toEqual(['u to p']);
    expect(waysOn('p', 't')).toEqual(['p to t']);
    expect(waysOn('w', 'u')).toEqual(['w to u']);
    expect(waysOn('b', 'p')).toEqual([LinkWay.both]);
  });

  it('has the color of the line, and the width in which the map draws it', () => {
    const { lines } = ofBox('p');
    const widthTo = (name: string): LineWidth | undefined =>
      lines.find(({ ends }) => nameOf(ends.far.place) === name)?.width;

    expect(lines.map(({ color }) => color)).toEqual(lines.map(({ way }) => way));
    expect([widthTo('u'), widthTo('b')]).toEqual([LineWidth.lit, LineWidth.strong]);
  });

  it('is a box by itself, or a file with the box around it at its lines', () => {
    const [box, file] = [ofBox('p'), ofFile('p')];
    const placed = found(LAYOUT.groups.find(({ group }) => group === groupOf('p')));
    const inside = found(placed.files.find((each) => each.file === fileOf('p')));

    expect(box.thing?.isInBox).toBe(false);
    expect(box.thing?.frame.kind).toBe(FrameKind.box);
    expect(file.thing?.isInBox).toBe(true);
    expect(file.thing?.frame).toMatchObject({
      kind: FrameKind.card,
      place: {
        x: placed.x + inside.x,
        y: placed.y + inside.y,
        width: inside.width,
        height: inside.height,
      },
    });
    expect(file.lines.map(({ ends }) => ends)).toEqual(box.lines.map(({ ends }) => ends));
    expect(file.lines.every(({ ends }) => ends.atPick.kind === FrameKind.box)).toBe(true);
  });
});

describe('what the light passes over with boxes opened', () => {
  const { CLOSED, LAYOUT: OPENED, SOURCES, boxOf, codeOf, letterOf, lineIn, placed } = inBoxes;

  const lightOf = (picked: Picked, layout = OPENED): LitPick =>
    found(lightOnGroups(layout, found(pickOnGroups(SOURCES, layout, picked))));
  const ofCard = (name: string, layout = OPENED): LitPick =>
    lightOf({ kind: PickedKind.code, code: codeOf(name) }, layout);

  const movedInto = (corner: Point, { x, y, width, height }: Box): Box => ({
    x: corner.x + x,
    y: corner.y + y,
    width,
    height,
  });

  /** `abch` for a box, and `abch: a` for the frame of a file in it. */
  const placesOn = (layout: typeof OPENED): [name: string, place: Box][] =>
    layout.groups.flatMap((box) => {
      const name = box.group.files.map(letterOf).join('');
      const files = box.files.map((file): [string, Box] => [
        `${name}: ${letterOf(file.file)}`,
        movedInto(box, file),
      ]);

      return [[name, box], ...files];
    });
  const nameAt = ({ x, y, width, height }: Box, layout = OPENED): string =>
    found(
      placesOn(layout).find(
        ([, place]) =>
          place.x === x && place.y === y && place.width === width && place.height === height,
      ),
    )[0];
  const linesOf = ({ lines }: LitPick, layout = OPENED): string[] =>
    lines.map(({ ends, way, inBox }) =>
      [
        `${nameAt(ends.atPick.place, layout)} – ${nameAt(ends.far.place, layout)}`,
        way,
        ...(inBox === undefined ? [] : [`in ${inBox.files.map(letterOf).join('')}`]),
      ].join(', '),
    );

  it('goes from a card to the files and boxes that are linked with it directly, both ways', () => {
    const light = ofCard('a/pick');
    const box = placed('abch');
    const file = found(box.files[0]);
    const card = found(
      file.cards?.find(({ content }) => content.card.node.code === codeOf('a/pick')),
    );

    expect(light.thing).toEqual({
      frame: { place: movedInto(box, movedInto(file, card)), kind: FrameKind.card },
      isInBox: true,
    });
    expect(linesOf(light)).toEqual([
      'abch – dei, out',
      'abch – fg, in',
      'abch: a – abch: b, in, in abch',
    ]);
    expect(light.lines.filter((line) => !endsWhereItSays(line))).toEqual([]);
    expect(light.lines.map(({ ends }) => [ends.atPick.kind, ends.far.kind])).toEqual(
      light.lines.map(() => [FrameKind.box, FrameKind.box]),
    );
  });

  it('knows at which end of a line in a box the pick is', () => {
    const light = ofCard('b/user');

    expect(linesOf(light)).toEqual([
      'abch: b – abch: a, out, in abch',
      'abch: b – abch: c, in, in abch',
    ]);
    expect(light.lines.map(({ isPickAtEnd }) => isPickAtEnd)).toEqual([true, false]);
    expect(light.lines.filter((line) => !endsWhereItSays(line))).toEqual([]);
  });

  it('counts the points of a line in a box from the corner of the map, and its path from the box', () => {
    const inside = found(ofCard('a/pick').lines.find(({ inBox }) => inBox !== undefined));
    const { points, path, width } = inside;
    const [box, { points: fromBox }] = [placed('abch'), lineIn('abch', 'ab')];

    expect([box.x, box.y]).not.toEqual([0, 0]);
    expect(points).toEqual(fromBox.map(({ x, y }) => ({ x: box.x + x, y: box.y + y })));
    expect(path).toBe(
      shapeOf({ points: fromBox, width, isStartUsed: true, isEndUsed: false }).line,
    );
  });

  it('has the whole frame of an opened file that is picked, with the corners of a box', () => {
    const light = lightOf({ kind: PickedKind.file, file: inBoxes.fileOf('a') });

    expect(nameAt(found(light.thing).frame.place)).toBe('abch: a');
    expect(light.thing).toMatchObject({ frame: { kind: FrameKind.box }, isInBox: true });
    expect(linesOf(light)).toEqual(linesOf(ofCard('a/pick')));
  });

  it('is the box alone when an opened one is picked, with none of the lines in it', () => {
    const light = lightOf({ kind: PickedKind.group, group: boxOf('abch') });

    expect(light.thing).toEqual({
      frame: { place: placed('abch'), kind: FrameKind.box },
      isInBox: false,
    });
    expect(linesOf(light)).toEqual(['abch – dei, out', 'abch – fg, in']);
  });

  it('is a picked line alone, between boxes or between two files of one', () => {
    const between = lightOf({ kind: PickedKind.groups, line: found(OPENED.lines[0]).link });
    const toClosed = lightOf({ kind: PickedKind.groups, line: found(OPENED.lines[1]).link });
    const inside = lightOf({ kind: PickedKind.groups, line: lineIn('abch', 'ab').link });

    expect([between.thing, inside.thing]).toEqual([undefined, undefined]);
    expect(linesOf(between)).toEqual(['abch – dei, out']);
    expect(linesOf(toClosed)).toEqual(['abch – fg, in']);
    expect(linesOf(inside)).toEqual(['abch: a – abch: b, in, in abch']);
    expect(inside.lines.map(({ color }) => color)).toEqual(between.lines.map(({ color }) => color));
  });

  it('is the square of a card in a closed box', () => {
    const light = ofCard('a/near', CLOSED);
    const box = found(CLOSED.groups.find(({ group }) => group === boxOf('abch')));
    const file = found(box.files.find((each) => each.file === inBoxes.fileOf('a')));
    const [, second] = found(file.squares);

    expect(light.thing).toEqual({
      frame: { place: movedInto(box, movedInto(file, found(second))), kind: FrameKind.square },
      isInBox: true,
    });
    expect(second).toMatchObject({ width: 9, height: 9 });
  });

  it('has the lines of the box around a card in a closed box, as before', () => {
    const light = ofCard('a/pick', CLOSED);

    expect(linesOf(light, CLOSED)).toEqual(['abch – dei, out', 'abch – fg, in']);
  });
});
