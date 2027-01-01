import type { FileGroup, GroupFile, GroupSpot } from '../../model/file-groups.js';
import { linkCount, type LineLinks, type LinkBetween } from '../../model/group-links.js';
import {
  PickedKind,
  hasLinks,
  hasPieces,
  linkedCode,
  pickedCode,
  type Picked,
  type PickedLinks,
  type PickedPieces,
} from '../../model/paths.js';
import type { PlacedCode } from '../../model/placed-code.js';
import { pickCounts } from '../../model/pick-counts.js';
import type { Reached } from '../../model/reach.js';
import type { Review } from '../../model/review.js';
import { visible } from '../../text/visible.js';
import { FrameState, PLAIN, type FrameLook } from '../../ui/frame.js';
import { STROKE } from '../../ui/values.js';
import { cardOf, type FileSpot } from '../map-state.js';
import {
  MOST_PLACES,
  wordsOnLines,
  type LinesOnMap,
  type LitLine,
  type OtherLine,
  type PlacedWords,
} from '../pick/line-words.js';
import { endsText, linksLabel, piecesText, type PickText } from '../pick/pick-text.js';
import type { Box } from '../layout.js';
import { LineState, LineStrength, type LineLook } from './box-line.js';
import { cornerButton, titleStripHeight } from './box-sizes.js';
import type { FileNameOf } from './file-names.js';
import {
  isOpened,
  findSquare,
  type FileLine,
  type GroupLayout,
  type GroupLine,
  type PlacedGroup,
} from './group-layout.js';
import type { GroupLook } from './group-text.js';
import { widthFor, type DrawnLine, type Point } from './line-shape.js';
import type { LineStanding } from './line-text.js';
import { litGroups, pickedEnds, type LitGroups } from './lit-groups.js';

export interface LineOnMap extends Omit<DrawnLine, 'points'> {
  strength: LineStrength;
  /** None while nothing is picked. */
  look?: LineLook;
}

export type LookOfLine = (line: GroupLine | FileLine) => LineOnMap;

export interface LooksOfGroup {
  look: GroupLook;
  lookOfFile: (file: GroupFile) => FrameLook;
  /** Asked only in an opened box, as is `lookOfLine`. */
  lookOfCard: (card: PlacedCode) => FrameLook;
  lookOfLine: LookOfLine;
  /** On those lines, counted from the corner of the box. */
  words: readonly PlacedWords[];
}

export interface PickOnGroups extends PickText {
  /** Whether a line, or one link, is picked, and not code. */
  isLink: boolean;
  /** Absent for a link, and for code without a card. */
  spot?: FileSpot;
  /** Where it is on the map: the spot, or the ends of its links. */
  places: readonly FileSpot[];
  looksOf: (group: FileGroup) => LooksOfGroup;
  lookOfLine: LookOfLine;
  /** None for a line that has nothing to do with it. */
  standingOf: (line: LineLinks) => LineStanding | undefined;
  /** On the lines between the boxes. */
  words: readonly PlacedWords[];
  /** Whether a line that is lit in full is without its words, also in an opened box. */
  isWithoutSomeWords: boolean;
}

export interface PickSources extends Pick<Review, 'trees' | 'groupedFiles' | 'reachOf'> {
  details: Pick<Review['details'], 'notesOn' | 'connection'>;
}

/** As it is when nothing is picked. */
export function plainLine({ link }: GroupLine | FileLine): LineOnMap {
  return {
    strength: LineStrength.full,
    width: widthFor(linkCount(link)),
    isStartUsed: link.toFirst.length > 0,
    isEndUsed: link.toSecond.length > 0,
  };
}

function dimmedLine(line: GroupLine | FileLine): LineOnMap {
  return {
    ...plainLine(line),
    strength: LineStrength.faint,
    look: { state: LineState.dimmed },
  };
}

function litLine(line: GroupLine | FileLine, lit: LitGroups): LineOnMap {
  const reached = lit.ofLine(line.link);

  if (reached === undefined) {
    return dimmedLine(line);
  }

  const { way, isFurther, links, isFirstUsed, isSecondUsed } = reached;

  return {
    strength: isFurther ? LineStrength.further : LineStrength.full,
    look: { state: isFurther ? LineState.further : LineState.lit, way },
    width: widthFor(links),
    isStartUsed: isFirstUsed,
    isEndUsed: isSecondUsed,
  };
}

function standingIn(line: LineLinks, lit: LitGroups): LineStanding | undefined {
  const [reached, steps] = [lit.ofLine(line), lit.stepsTo(line)];

  if (reached === undefined || steps === undefined) {
    return undefined;
  }

  const { way, users = 0, used = 0 } = reached;

  return { look: { state: FrameState.lit, way, steps }, users, used };
}

function lookOf<Found extends Reached>(
  reached: Found | undefined,
): (Found & { state: typeof FrameState.lit }) | { state: typeof FrameState.dimmed } {
  return reached === undefined
    ? { state: FrameState.dimmed }
    : { ...reached, state: FrameState.lit };
}

/** In a picked box all is as before, but no line has the color of one that only the old code has. */
const IN_PICKED_BOX: LooksOfGroup = {
  look: { state: FrameState.picked },
  lookOfFile: () => PLAIN,
  lookOfCard: () => PLAIN,
  lookOfLine: (line) => ({ ...plainLine(line), look: { state: LineState.dimmed } }),
  words: [],
};

function eachForItself(
  group: FileGroup,
  lit: LitGroups,
  words: readonly PlacedWords[] = [],
): LooksOfGroup {
  return {
    look: lookOf(lit.ofBox(group)),
    lookOfFile: (file) => lookOf(lit.ofFile(file)),
    lookOfCard: (card) => lookOf(lit.ofCard(card)),
    lookOfLine: (line) => litLine(line, lit),
    words,
  };
}

/** The card of the pick, where its box is open or a square stands for it. */
export function findShownCard(
  layout: GroupLayout,
  spot: FileSpot | undefined,
): PlacedCode | undefined {
  if (spot === undefined || !('card' in spot)) {
    return undefined;
  }

  const { group, card } = spot;
  const hasSquare = layout.groups
    .filter((placed) => placed.group === group)
    .some(({ files }) => files.some((file) => findSquare(file, card) !== undefined));

  return hasSquare || isOpened(layout, group) ? card : undefined;
}

/** The card is picked where it can be seen, and else its file. */
function aroundPick(
  { file, card }: Pick<GroupSpot, 'file'> & Partial<GroupSpot>,
  others: LooksOfGroup,
): LooksOfGroup {
  return {
    ...others,
    look: { state: FrameState.around },
    lookOfFile: (one) =>
      one === file
        ? { state: card === undefined ? FrameState.picked : FrameState.around }
        : others.lookOfFile(one),
    lookOfCard: (one) => {
      if (one === card) {
        return { state: FrameState.picked };
      }

      return card === undefined && file.cards.includes(one) ? PLAIN : others.lookOfCard(one);
    },
  };
}

function spotOfFile(ofItsCard: GroupSpot | undefined): FileSpot | undefined {
  return ofItsCard && { group: ofItsCard.group, file: ofItsCard.file };
}

function spotOf({ trees, groupedFiles }: PickSources, picked: PickedPieces): FileSpot | undefined {
  switch (picked.kind) {
    case PickedKind.group:
      return { group: picked.group };
    case PickedKind.file:
      return spotOfFile(groupedFiles.spotOf(picked.file.cards[0]?.node.id));
    case PickedKind.code:
      return groupedFiles.spotOf(cardOf(trees, picked.code)?.card);
  }
}

function namesIn({ groups }: GroupLayout): FileNameOf {
  const names = new Map(
    groups.flatMap(({ files }) => files.map(({ file, name }) => [file.path, name] as const)),
  );

  return (path) => names.get(path) ?? visible(path);
}

/** The words count what the line shows of its links: “ins” use the pick, and it uses the “outs”. */
function linesToName<Thing>(
  things: readonly Thing[],
  lines: readonly { link: LinkBetween<Thing>; points: readonly Point[] }[],
  lit: LitGroups,
): Pick<LinesOnMap, 'lit' | 'others'> {
  const numberOf = new Map(things.map((thing, index) => [thing, index]));
  const inFull: LitLine[] = [];
  const others: OtherLine[] = [];

  for (const { link, points } of lines) {
    const { users, used, isFurther = false } = lit.ofLine(link) ?? {};
    const [first, second] = [numberOf.get(link.first), numberOf.get(link.second)];

    if (users === undefined || used === undefined || first === undefined || second === undefined) {
      others.push({ points, isFurther });
    } else {
      inFull.push({ points, boxes: [first, second], ins: users, outs: used });
    }
  }

  return { lit: inFull, others };
}

/** What words in an opened box stay off: its files, its title, its frame, and all that is outside. */
function areasIn({ group, files, width, height }: PlacedGroup): Box[] {
  return [
    ...files,
    { x: 0, y: -height, width, height: height + titleStripHeight(group) },
    { x: 0, y: height - STROKE.lit, width, height },
    { x: STROKE.lit - width, y: -height, width, height: 3 * height },
    { x: width - STROKE.lit, y: -height, width, height: 3 * height },
  ];
}

function withPlace(words: readonly (PlacedWords | undefined)[]): PlacedWords[] {
  return words.filter((each) => each !== undefined);
}

interface WordsOnGroups extends Pick<PickOnGroups, 'words' | 'isWithoutSomeWords'> {
  /** Counted from the corner of the box. */
  wordsInBox: ReadonlyMap<FileGroup, readonly PlacedWords[]>;
}

/** One search for the lines of the map, and one for each opened box with a line that is lit in full. */
function wordsFor({ groups, lines }: GroupLayout, lit: LitGroups): WordsOnGroups {
  const onMap = linesToName(
    groups.map(({ group }) => group),
    lines,
    lit,
  );
  const inBoxes = groups
    .map((box) => ({ box, named: linesToName(box.group.files, box.lines ?? [], lit) }))
    .filter(({ named }) => named.lit.length > 0);
  const limit = Math.floor(MOST_PLACES / (1 + inBoxes.length));
  const buttons = groups.map(cornerButton);
  const words = wordsOnLines({ ...onMap, boxes: groups, buttons, limit });
  const inside = inBoxes.map(({ box, named }) => ({
    group: box.group,
    words: wordsOnLines({ ...named, boxes: areasIn(box), limit }),
  }));

  return {
    words: withPlace(words),
    wordsInBox: new Map(inside.map((box) => [box.group, withPlace(box.words)])),
    isWithoutSomeWords: [words, ...inside.map((box) => box.words)].flat().includes(undefined),
  };
}

function piecesOnGroups(
  sources: PickSources,
  layout: GroupLayout,
  picked: PickedPieces,
): PickOnGroups {
  const reach = sources.reachOf(pickedCode(picked));
  const spot = spotOf(sources, picked);
  const lit = litGroups(reach, spot);
  const { words, wordsInBox, isWithoutSomeWords } = wordsFor(layout, lit);

  return {
    isLink: false,
    ...piecesText(picked, {
      counts: pickCounts(reach, sources.details.notesOn),
      hasCard: spot !== undefined,
      nameOfFile: namesIn(layout),
    }),
    ...(spot === undefined ? {} : { spot }),
    places: spot === undefined ? [] : [spot],
    looksOf: (group) => {
      const each = eachForItself(group, lit, wordsInBox.get(group));

      if (group !== spot?.group) {
        return each;
      }

      const { file } = spot;

      if (file === undefined) {
        return IN_PICKED_BOX;
      }

      const card = findShownCard(layout, spot);

      return aroundPick({ file, ...(card && { card }) }, each);
    },
    lookOfLine: (line) => litLine(line, lit),
    standingOf: (line) => standingIn(line, lit),
    words,
    isWithoutSomeWords,
  };
}

function linksOnGroups(
  { trees, groupedFiles, details }: PickSources,
  picked: PickedLinks,
): PickOnGroups {
  const ends = linkedCode(picked).flatMap((code) => cardOf(trees, code) ?? []);
  const after = picked.kind === PickedKind.link ? endsText(ends.length) : undefined;
  const { isEnd, isPicked } = pickedEnds(picked);
  const lookAt = (place: Pick<GroupFile, 'cards'>): GroupLook & FrameLook => ({
    state: isEnd(place) ? FrameState.end : FrameState.dimmed,
  });
  const lookOfLine = (line: GroupLine | FileLine): LineOnMap =>
    isPicked(line.link)
      ? { ...plainLine(line), look: { state: LineState.picked } }
      : dimmedLine(line);

  return {
    isLink: true,
    places: ends.flatMap(({ card }) => groupedFiles.spotOf(card) ?? []),
    label: linksLabel(picked, ({ from, to }) => details.connection(from, to)?.isOldUse === true),
    ...(after === undefined ? {} : { after }),
    looksOf: (group) => ({
      look: lookAt(group),
      lookOfFile: lookAt,
      lookOfCard: (card) => lookAt({ cards: [card] }),
      lookOfLine,
      words: [],
    }),
    lookOfLine,
    standingOf: (line) => (isPicked(line) ? { look: { state: FrameState.picked } } : undefined),
    words: [],
    isWithoutSomeWords: false,
  };
}

/** Undefined for what the map with boxes of files can't show: a story, a circle, and links between folders. */
export function pickOnGroups(
  sources: PickSources,
  layout: GroupLayout,
  picked: Picked,
): PickOnGroups | undefined {
  if (hasPieces(picked)) {
    return piecesOnGroups(sources, layout, picked);
  }

  return hasLinks(picked) ? linksOnGroups(sources, picked) : undefined;
}
