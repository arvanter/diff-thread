import { describe, expect, it } from 'vitest';
import type { Box } from '../../../src/map/layout.js';
import { groupLayouts } from '../../../src/map/boxes/group-layout.js';
import { lightOnGroups } from '../../../src/map/boxes/light-on-groups.js';
import { LineWidth, type Point } from '../../../src/map/boxes/line-shape.js';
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
