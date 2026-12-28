import { openLayouts } from '../../src/map/boxes/open-layouts.js';
import type { PickSources } from '../../src/map/boxes/pick-on-groups.js';
import { CardMode } from '../../src/map/card-text.js';
import type { FileLine, PlacedGroup } from '../../src/map/boxes/group-layout.js';
import type { CodeRef } from '../../src/model/code-refs.js';
import { groupSpots, type FileGroup, type GroupFile } from '../../src/model/file-groups.js';
import { groupLinks } from '../../src/model/group-links.js';
import type { PlacedCode } from '../../src/model/placed-code.js';
import { reviewOf } from '../../src/model/review.js';
import { found } from './found.js';
import { codeAt, linked } from './made-up-change.js';
import { fullStep, modified, packageOf, story, unchanged } from './review-package.js';

export const nameOf = ({ filePath, node }: PlacedCode): string =>
  `${filePath.slice('src/'.length, -'.ts'.length)}/${node.code.symbol.qualifiedName}`;

/** Named by their files: the box `abch` holds `a.ts`, `b.ts`, `c.ts` and `h.ts`. */
const BOXES = ['abch', 'dei', 'fg'] as const;

export type BoxName = (typeof BOXES)[number];

/**
 * Around `a/pick`: `b/user` and `f/user` use it, and it uses `a/near` and `d/used`. Further on are
 * `a/far`, `c/far` and `e/below`. Only the old code has the line between `c` and `h`, and `h/one`
 * uses `e/other` through code without a card.
 */
const CARDS = [
  ...['a/pick', 'a/near', 'a/far', 'a/none', 'b/user', 'c/far', 'c/other', 'h/one'],
  ...['d/used', 'e/below', 'e/other', 'i/lone', 'f/user', 'g/one'],
];

const LINKS = [
  ...['a/pick > a/near', 'a/near > a/far', 'b/user > a/pick', 'c/far > b/user', 'c/other - h/one'],
  ...['a/pick > d/used', 'd/used > e/below', 'e/other > i/lone', 'f/user > a/pick'],
  ...['h/one > x/x', 'x/x > e/other', 'f/user > g/one'],
];

export const REVIEW = reviewOf(
  packageOf({
    stories: [
      story(
        modified(codeAt('a/pick')),
        ...CARDS.slice(1).map((name) => fullStep(modified(codeAt(name)), 1)),
      ),
    ],
    edgeUses: linked(...LINKS),
    context: { symbols: [unchanged(codeAt('x/x'), 1)], edges: [], frontier: [] },
  }),
);

const cardsIn = (files: string): PlacedCode[] =>
  REVIEW.cards.filter((card) => files.includes(nameOf(card).charAt(0)));

function boxNamed(name: BoxName): FileGroup {
  return {
    namedAfter: found(cardsIn(name)[0]),
    files: name.split('').map((file) => ({
      path: `src/${file}.ts`,
      cards: cardsIn(file),
      lines: { added: 0, removed: 0 },
      cardsWithWarning: 0,
      isRemoved: false,
      isUnchanged: false,
    })),
    cards: cardsIn(name),
  };
}

const GROUPS = BOXES.map(boxNamed);
const GROUPED = {
  groups: GROUPS,
  links: groupLinks(GROUPS, REVIEW.linkedCards),
  spotOf: groupSpots(GROUPS),
};

export const SOURCES: PickSources = { ...REVIEW, groupedFiles: GROUPED };

export const boxOf = (name: BoxName): FileGroup => found(GROUPS[BOXES.indexOf(name)]);
export const fileOf = (name: string): GroupFile =>
  found(GROUPS.flatMap(({ files }) => files).find(({ path }) => path === `src/${name}.ts`));
const cardOf = (name: string): PlacedCode =>
  found(REVIEW.cards.find((card) => nameOf(card) === name));

export const codeOf = (name: string): CodeRef => cardOf(name).node.code;

/** The map with its boxes closed, and then with two of them opened. */
const layoutWith = openLayouts(GROUPED, REVIEW.linkedCards);

export const CLOSED = layoutWith(CardMode.compact, new Set());

export const LAYOUT = layoutWith(CardMode.compact, new Set([boxOf('abch'), boxOf('dei')]));

export const placed = (name: BoxName): PlacedGroup => found(LAYOUT.groups[BOXES.indexOf(name)]);
export const letterOf = ({ path }: GroupFile): string => path.charAt('src/'.length);

export const lineIn = (name: BoxName, ends: string): FileLine =>
  found(
    placed(name).lines?.find(
      ({ link: { first, second } }) => `${letterOf(first)}${letterOf(second)}` === ends,
    ),
  );
