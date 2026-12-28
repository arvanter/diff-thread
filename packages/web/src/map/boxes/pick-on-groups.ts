import type { FileGroup, GroupFile, GroupSpot } from '../../model/file-groups.js';
import { linkCount, type GroupLink } from '../../model/group-links.js';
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
import { pickCounts } from '../../model/pick-counts.js';
import type { ReachedTogether } from '../../model/reach.js';
import type { Review } from '../../model/review.js';
import { visible } from '../../text/visible.js';
import { FrameState, PLAIN, type FrameLook } from '../../ui/frame.js';
import { cardOf, type FileSpot } from '../map-state.js';
import {
  wordsOnLines,
  type LitLine,
  type OtherLine,
  type PlacedWords,
} from '../pick/line-words.js';
import { endsText, linksLabel, piecesText, type PickText } from '../pick/pick-text.js';
import { LineState, LineStrength, type LineLook } from './box-line.js';
import type { FileNameOf } from './file-names.js';
import type { GroupLayout, GroupLine } from './group-layout.js';
import type { GroupLook } from './group-text.js';
import { widthFor, type DrawnLine } from './line-shape.js';
import type { LineStanding } from './line-text.js';
import { litGroups, pickedEnds, type LitGroups } from './lit-groups.js';

export interface LineOnMap extends Omit<DrawnLine, 'points'> {
  strength: LineStrength;
  /** None while nothing is picked. */
  look?: LineLook;
}

interface LooksOfGroup {
  look: GroupLook;
  lookOfFile: (file: GroupFile) => FrameLook;
}

export interface PickOnGroups extends PickText {
  /** Whether a line, or one link, is picked, and not code. */
  isLink: boolean;
  /** Absent for a link, and for code without a card. */
  spot?: FileSpot;
  /** Where it is on the map: the spot, or the ends of its links. */
  places: readonly FileSpot[];
  looksOf: (group: FileGroup) => LooksOfGroup;
  lookOfLine: (line: GroupLine) => LineOnMap;
  /** None for a line that has nothing to do with it. */
  standingOf: (line: GroupLink) => LineStanding | undefined;
  words: readonly PlacedWords[];
  /** Whether a line that is lit in full is without its words. */
  isWithoutSomeWords: boolean;
}

export interface PickSources extends Pick<Review, 'trees' | 'groupedFiles' | 'reachOf'> {
  details: Pick<Review['details'], 'notesOn' | 'connection'>;
}

/** As it is when nothing is picked. */
export function plainLine({ link }: GroupLine): LineOnMap {
  return {
    strength: LineStrength.full,
    width: widthFor(linkCount(link)),
    isStartUsed: link.toFirst.length > 0,
    isEndUsed: link.toSecond.length > 0,
  };
}

function dimmedLine(line: GroupLine): LineOnMap {
  return {
    ...plainLine(line),
    strength: LineStrength.faint,
    look: { state: LineState.dimmed },
  };
}

function litLine(line: GroupLine, lit: LitGroups): LineOnMap {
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

function standingIn(line: GroupLink, lit: LitGroups): LineStanding | undefined {
  const [reached, steps] = [lit.ofLine(line), lit.stepsTo(line)];

  if (reached === undefined || steps === undefined) {
    return undefined;
  }

  const { way, users = 0, used = 0 } = reached;

  return { look: { state: FrameState.lit, way, steps }, users, used };
}

function lookOf(reached: ReachedTogether | undefined): GroupLook {
  return reached === undefined
    ? { state: FrameState.dimmed }
    : { ...reached, state: FrameState.lit };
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
function wordsFor({ groups, lines }: GroupLayout, lit: LitGroups): (PlacedWords | undefined)[] {
  const numberOf = new Map(groups.map(({ group }, index) => [group, index]));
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

  return wordsOnLines({ lit: inFull, others, boxes: groups });
}

function piecesOnGroups(
  sources: PickSources,
  layout: GroupLayout,
  picked: PickedPieces,
): PickOnGroups {
  const reach = sources.reachOf(pickedCode(picked));
  const spot = spotOf(sources, picked);
  const lit = litGroups(reach, spot);
  const words = wordsFor(layout, lit);
  const placed = words.flatMap((each) => each ?? []);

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
      if (group !== spot?.group) {
        return { look: lookOf(lit.ofBox(group)), lookOfFile: (file) => lookOf(lit.ofFile(file)) };
      }

      return spot.file === undefined
        ? { look: { state: FrameState.picked }, lookOfFile: () => PLAIN }
        : {
            look: { state: FrameState.around },
            lookOfFile: (file) =>
              file === spot.file ? { state: FrameState.picked } : lookOf(lit.ofFile(file)),
          };
    },
    lookOfLine: (line) => litLine(line, lit),
    standingOf: (line) => standingIn(line, lit),
    words: placed,
    isWithoutSomeWords: placed.length < words.length,
  };
}

function linksOnGroups(
  { trees, groupedFiles, details }: PickSources,
  picked: PickedLinks,
): PickOnGroups {
  const ends = linkedCode(picked).flatMap((code) => cardOf(trees, code) ?? []);
  const after = picked.kind === PickedKind.link ? endsText(ends.length) : undefined;
  const { isEnd, isPicked } = pickedEnds(picked);
  const lookAt = (place: FileGroup | GroupFile): GroupLook & FrameLook => ({
    state: isEnd(place) ? FrameState.end : FrameState.dimmed,
  });

  return {
    isLink: true,
    places: ends.flatMap(({ card }) => groupedFiles.spotOf(card) ?? []),
    label: linksLabel(picked, ({ from, to }) => details.connection(from, to)?.isOldUse === true),
    ...(after === undefined ? {} : { after }),
    looksOf: (group) => ({ look: lookAt(group), lookOfFile: lookAt }),
    lookOfLine: (line) =>
      isPicked(line.link)
        ? { ...plainLine(line), look: { state: LineState.picked } }
        : dimmedLine(line),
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
