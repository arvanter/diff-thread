import { describe, expect, it } from 'vitest';
import { titleStripHeight } from '../../../src/map/boxes/box-sizes.js';
import { openLayouts } from '../../../src/map/boxes/open-layouts.js';
import { CardMode } from '../../../src/map/card-text.js';
import type { Box } from '../../../src/map/layout.js';
import { elementIdOf, type Spot } from '../../../src/map/map-state.js';
import {
  PieceKind,
  piecesBetween,
  placeOf,
  spotAt,
  type MapAtRest,
  type Piece,
  type SeenPlace,
} from '../../../src/map/movement/pieces.js';
import { boxOfSpot, firstView, placeAfter, type MapPlace } from '../../../src/map/view.js';
import type { FileGroup } from '../../../src/model/file-groups.js';
import { reviewOf } from '../../../src/model/review.js';
import { found } from '../../helpers/found.js';
import { mapByFolderReview } from '../../helpers/map-by-folder-change.js';
import { SOURCES, REVIEW, boxOf, codeOf, fileOf } from '../../helpers/opened-boxes.js';

const WINDOW = { width: 1390, height: 631 };
const EVERYTHING = { width: 100_000, height: 100_000 };
const WAYS = [0, 0.25, 0.5, 0.75, 1];

const big = reviewOf(mapByFolderReview());
const layoutOf = openLayouts(big.groupedFiles, big.linkedCards);
const { groups } = big.groupedFiles;

const smallLayout = openLayouts(SOURCES.groupedFiles, REVIEW.linkedCards);
const FULL: MapPlace = { x: 0, y: 0, zoom: 1 };

const cornerOf = ({ x, y }: Box): number[] => [x, y];

const onScreen = (map: MapAtRest, spot: Spot): SeenPlace => {
  const { x, y, zoom } = map.place;
  const box = found(boxOfSpot(map.layout, spot));

  return {
    x: x + box.x * zoom,
    y: y + box.y * zoom,
    width: box.width * zoom,
    height: box.height * zoom,
    zoom,
  };
};

/** A box is opened, or closed, and its title stays where it is. */
function toggled(mode: CardMode, group: FileGroup): { closed: MapAtRest; open: MapAtRest } {
  const [before, after] = [layoutOf(mode, new Set()), layoutOf(mode, new Set([group]))];
  const place = firstView(before, WINDOW);

  return {
    closed: { layout: before, place },
    open: {
      layout: after,
      place: placeAfter({ place, window: WINDOW, before, after }, { group }),
    },
  };
}

const pieceWith = (pieces: readonly Piece[], spot: Spot): Piece =>
  found(pieces.find(({ id }) => id === elementIdOf(spot)));

describe.each([CardMode.compact, CardMode.detailed])(
  'a box of the big change that opens or closes, with %s cards',
  (mode) => {
    const all = groups.flatMap((group) => {
      const { closed, open } = toggled(mode, group);

      return [
        { group, before: closed, after: open },
        { group, before: open, after: closed },
      ];
    });
    const moved = all.map((each) => ({
      ...each,
      pieces: piecesBetween(each.before, each.after, { window: EVERYTHING }),
    }));

    it('has its title where it was, all the way', () => {
      for (const { group, before, pieces } of moved) {
        const piece = pieceWith(pieces, { group });

        expect(piece.kind).toBe(PieceKind.frame);

        for (const way of WAYS) {
          const [x, y] = cornerOf(placeOf(piece, way));

          expect(x).toBeCloseTo(onScreen(before, { group }).x, 6);
          expect(y).toBeCloseTo(onScreen(before, { group }).y, 6);
        }
      }
    });

    it('has its button on its upper right corner, all the way', () => {
      for (const { group, pieces } of moved) {
        const button = pieceWith(pieces, { group, isButton: true });

        for (const way of WAYS) {
          const [box, at] = [placeOf(pieceWith(pieces, { group }), way), placeOf(button, way)];

          expect(at.x + at.width / 2).toBeCloseTo(box.x + box.width, 6);
          expect(at.y + at.height / 2).toBeCloseTo(box.y, 6);
        }
      }
    });

    it('goes with all others from the old place to exactly the new one', () => {
      for (const { before, after, pieces } of moved) {
        for (const placed of after.layout.groups) {
          const piece = pieceWith(pieces, { group: placed.group });
          const [start, end] = [placeOf(piece, 0), placeOf(piece, 1)];
          const { place } = after;

          expect(start.x).toBeCloseTo(onScreen(before, { group: placed.group }).x, 1);
          expect(start.y).toBeCloseTo(onScreen(before, { group: placed.group }).y, 1);
          expect(end).toEqual({
            x: place.x + placed.x * place.zoom,
            y: place.y + placed.y * place.zoom,
            width: placed.width * place.zoom,
            height: placed.height * place.zoom,
            zoom: place.zoom,
          });
        }
      }
    });

    it('has each of its files as a piece, and the other boxes as one', () => {
      for (const { group, pieces } of moved) {
        const others = pieces.filter((piece) => piece.group !== group);

        expect(pieces.filter(({ kind }) => kind === PieceKind.file)).toHaveLength(
          group.files.length,
        );
        expect(others.map(({ kind }) => kind)).toEqual(groups.slice(1).map(() => PieceKind.whole));
      }
    });
  },
);

describe('the pieces of a movement', () => {
  const box = boxOf('abch');
  const open = new Set([box]);
  const closedMap = { layout: smallLayout(CardMode.compact, new Set()), place: FULL };
  const openMap = { layout: smallLayout(CardMode.compact, open), place: FULL };
  const detailedMap = { layout: smallLayout(CardMode.detailed, open), place: FULL };

  it('are the cards too when they are on both maps, as with other cards', () => {
    const cards = (before: MapAtRest, after: MapAtRest): number =>
      piecesBetween(before, after, { window: EVERYTHING }).filter(
        ({ kind }) => kind === PieceKind.card,
      ).length;

    expect(cards(openMap, detailedMap)).toBe(box.cards.length);
    expect([cards(closedMap, openMap), cards(openMap, closedMap)]).toEqual([0, 0]);
  });

  it('are only those near the window at the start or at the end', () => {
    const far = { ...openMap, place: { x: 5000, y: 0, zoom: 1 } };
    const pieces = (before: MapAtRest, after: MapAtRest): number =>
      piecesBetween(before, after, { window: WINDOW }).length;

    expect(pieces({ ...closedMap, place: far.place }, far)).toBe(0);
    expect(pieces(closedMap, far)).toBeGreaterThan(0);
    expect(pieces({ ...closedMap, place: far.place }, openMap)).toBeGreaterThan(0);
  });

  it('go on from where they are seen when another movement begins on the way', () => {
    const onTheWay = piecesBetween(closedMap, openMap, { window: EVERYTHING }).map((piece) => ({
      piece,
      now: placeOf(piece, 0.4),
    }));
    const back = piecesBetween(openMap, closedMap, { window: EVERYTHING, onTheWay });

    expect(back.map(({ id }) => id)).toEqual(onTheWay.map(({ piece }) => piece.id));
    expect(back.map(({ from }) => from)).toEqual(onTheWay.map(({ now }) => now));
    expect(back.map(({ to }) => to)).toEqual(onTheWay.map(({ piece }) => piece.from));
  });

  it('come out of a box that is on its way as a whole, right where that is', () => {
    const other = boxOf('dei');
    const bothOpen = {
      layout: smallLayout(CardMode.compact, new Set([box, other])),
      place: { x: 40, y: -30, zoom: 0.8 },
    };
    const onTheWay = piecesBetween(closedMap, openMap, { window: EVERYTHING }).map((piece) => ({
      piece,
      now: placeOf(piece, 0.4),
    }));
    const pieces = piecesBetween(openMap, bothOpen, { window: EVERYTHING, onTheWay });
    const whole = found(onTheWay.find(({ piece }) => piece.group === other)).now;
    const file = pieceWith(pieces, { group: other, file: fileOf('d') });
    const before = found(boxOfSpot(openMap.layout, { group: other, file: fileOf('d') }));
    const boxBefore = found(openMap.layout.groups.find(({ group }) => group === other));

    expect(pieceWith(pieces, { group: other }).from).toEqual(whole);
    expect(file.from.x).toBeCloseTo(whole.x + (before.x - boxBefore.x) * whole.zoom, 6);
    expect(file.from.y).toBeCloseTo(whole.y + (before.y - boxBefore.y) * whole.zoom, 6);
  });
});

describe('what is seen at a point on the way', () => {
  const box = boxOf('abch');
  const before = { layout: smallLayout(CardMode.compact, new Set()), place: FULL };
  const after = {
    layout: smallLayout(CardMode.compact, new Set([box])),
    place: { x: 30, y: 20, zoom: 0.8 },
  };
  const pieces = piecesBetween(before, after, { window: EVERYTHING });
  const middleOf = ({ x, y, width, height }: Box): { x: number; y: number } => ({
    x: x + width / 2,
    y: y + height / 2,
  });
  const seenOn = (spot: Spot, way: number): Spot | undefined =>
    spotAt(middleOf(placeOf(pieceWith(pieces, spot), way)), { after, pieces, way });

  it('is a round button and a file, where they are at that moment', () => {
    const [button, file] = [
      { group: box, isButton: true } as const,
      { group: box, file: fileOf('b') },
    ];

    expect(seenOn(button, 0.3)).toEqual(button);
    expect(seenOn(file, 0)).toEqual(file);
  });

  it('is a file down to its lower edge, while its box closes', () => {
    const spot = { group: box, file: fileOf('a') };
    const closing = piecesBetween(after, before, { window: EVERYTHING });
    const { x, y, width, height } = placeOf(pieceWith(closing, spot), 0.3);
    const at = { x: x + width / 2, y: y + height - 2 };

    expect(spotAt(at, { after: before, pieces: closing, way: 0.3 })).toEqual(spot);
  });

  it('is what is in a box that moves as a whole', () => {
    const other = boxOf('fg');
    const now = placeOf(pieceWith(pieces, { group: other }), 0.5);
    const placed = found(after.layout.groups.find(({ group }) => group === other));
    const [file] = placed.files;
    const place = found(file);

    expect(
      spotAt(
        {
          x: now.x + (place.x + place.width / 2) * now.zoom,
          y: now.y + (place.y + place.height / 2) * now.zoom,
        },
        { after, pieces, way: 0.5 },
      ),
    ).toEqual({ group: other, file: place.file });
  });

  it('is a card once that is easy to see, and before that nothing but the ground', () => {
    const group = box;
    const file = fileOf('a');
    const card = found(file.cards.find(({ node }) => node.code === codeOf('a/pick')));
    const end = onScreen(after, { group, file, card });
    const piece = pieceWith(pieces, { group, file });

    const at = (way: number): { x: number; y: number } => {
      const now = placeOf(piece, way);
      const larger = now.zoom / piece.to.zoom;

      return middleOf({
        x: now.x + (end.x - piece.to.x) * larger,
        y: now.y + (end.y - piece.to.y) * larger,
        width: end.width * larger,
        height: end.height * larger,
      });
    };

    expect(spotAt(at(0.1), { after, pieces, way: 0.1 })).not.toMatchObject({ card });
    expect(spotAt(at(0.8), { after, pieces, way: 0.8 })).toEqual({ group, file, card });
  });

  describe('on a check box', () => {
    const file = fileOf('a');
    const card = found(file.cards.find(({ node }) => node.code === codeOf('a/pick')));
    const [compact, detailed] = [CardMode.compact, CardMode.detailed].map((mode) => ({
      layout: smallLayout(mode, new Set([box])),
      place: FULL,
    }));
    const [start, end] = [found(compact), found(detailed)];
    const betweenCards = piecesBetween(start, end, { window: EVERYTHING });

    const seenAt = (spot: Spot, fromRight: number, way: number): Spot | undefined => {
      const now = placeOf(pieceWith(betweenCards, spot), way);
      const y = 'card' in spot ? now.y + now.height / 2 : now.y + 18;

      return spotAt(
        { x: now.x + now.width - fromRight, y },
        { after: end, pieces: betweenCards, way },
      );
    };

    it.each([0, 0.5, 1])('is that, at the right end of a card and of a title: %s', (way) => {
      for (const spot of [
        { group: box, file, card },
        { group: box, file },
      ]) {
        expect(seenAt(spot, 14, way)).toEqual({ ...spot, isCheckBox: true });
        expect(seenAt(spot, 40, way)).toEqual(spot);
      }

      expect(seenAt({ group: box, file, card }, 1, way)).toEqual({ group: box, file, card });
    });

    it('is as large as the map is on the way', () => {
      const smaller = { ...end, place: { x: 0, y: 0, zoom: 0.5 } };
      const pieces = piecesBetween({ ...start, place: smaller.place }, smaller, {
        window: EVERYTHING,
      });
      const spot = { group: box, file, card };
      const now = placeOf(pieceWith(pieces, spot), 0.5);
      const at = (fromRight: number): Spot | undefined =>
        spotAt(
          { x: now.x + now.width - fromRight, y: now.y + now.height / 2 },
          { after: smaller, pieces, way: 0.5 },
        );

      expect(at(7)).toEqual({ ...spot, isCheckBox: true });
      expect(at(15)).toEqual(spot);
    });
  });

  it('is the title of a box, and nothing beside it and below it', () => {
    const { x, y, width, height, zoom } = placeOf(pieceWith(pieces, { group: box }), 0.5);
    const inTitle = { x: x + 20, y: y + (titleStripHeight(box) * zoom) / 2 };

    expect(spotAt(inTitle, { after, pieces, way: 0.5 })).toEqual({ group: box });
    expect(
      spotAt({ x: x + width / 2, y: y + height - 1 }, { after, pieces, way: 0.5 }),
    ).toBeUndefined();
    expect(spotAt({ x: x - 40, y: y - 40 }, { after, pieces, way: 0.5 })).toBeUndefined();
  });

  it('is of two boxes over each other the one that lies on top', () => {
    const [first, second] = [after.layout.groups[0], after.layout.groups[1]].map(found);
    const onEachOther = pieces.map((piece) =>
      piece.group === found(second).group
        ? { ...piece, from: { ...piece.to, x: found(pieces[0]).to.x, y: found(pieces[0]).to.y } }
        : { ...piece, from: piece.to },
    );
    const title = {
      x: found(pieces[0]).to.x + 20,
      y: found(pieces[0]).to.y + 8,
    };

    expect(spotAt(title, { after, pieces: onEachOther, way: 0 })).toEqual({
      group: found(second).group,
    });
    expect(spotAt(title, { after, pieces: onEachOther, way: 1 })).toEqual({
      group: found(first).group,
    });
  });
});
