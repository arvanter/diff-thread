import { memo, useId, type JSX, type ReactNode } from 'react';
import { linkCount } from '../../model/group-links.js';
import { LinkWay } from '../../model/link-way.js';
import { getChangedCards } from '../../model/reviewed.js';
import { MapNodeKind } from '../../model/story-tree.js';
import { capitalized } from '../../text/amounts.js';
import { HOW_LONG_MARKS_LAST, REFERENCE_WORDS } from '../../text/words.js';
import { CardKind, CardSample, FrameState, isFurtherOn, type FrameLook } from '../../ui/frame.js';
import { CheckBoxSamples } from '../../ui/check-box.js';
import { LineCounts } from '../../ui/line-counts.js';
import { useKeptHeight } from '../../ui/use-kept-height.js';
import { CardMode } from '../card-text.js';
import { BoxLine, LineLayer, LineState, LineStrength, type LineLook } from './box-line.js';
import {
  isOpenBox,
  linesOn,
  type FileLine,
  type GroupLayout,
  type GroupLine,
} from './group-layout.js';
import { LineWidth, widthFor, type DrawnLine } from './line-shape.js';
import type { PickOnGroups } from './pick-on-groups.js';
import { SquareSamples } from './square-samples.js';
import { WarningCount } from './warning-count.js';

const SAMPLE_SIZE = { width: 32, height: 14 };
const SAMPLE_LINE: DrawnLine = {
  points: [
    { x: 4, y: 7 },
    { x: 28, y: 7 },
  ],
  width: LineWidth.link,
  isStartUsed: false,
  isEndUsed: true,
};

interface MarkProps {
  /** For the eye. */
  sample: ReactNode;
  words: string;
  /** Keeps its room, so that nothing moves when it comes or goes. */
  isHidden?: boolean;
}

const Mark = ({ sample, words, isHidden = false }: MarkProps): JSX.Element => (
  <li {...(isHidden ? { style: { visibility: 'hidden' } } : {})}>
    <span aria-hidden="true">{sample}</span> {words}
  </li>
);

interface LineMarkProps extends Partial<Pick<DrawnLine, 'width' | 'isStartUsed'>> {
  isOldUse?: boolean;
  isThrough?: boolean;
  look?: LineLook;
  strength?: LineStrength;
  words: string;
}

const LineMark = ({
  words,
  isOldUse = false,
  isThrough = false,
  strength,
  ...drawn
}: LineMarkProps): JSX.Element => {
  const line = <BoxLine {...SAMPLE_LINE} {...drawn} isOldUse={isOldUse} isThrough={isThrough} />;

  return (
    <Mark
      sample={
        <svg aria-hidden="true" {...SAMPLE_SIZE}>
          {strength === undefined ? line : <LineLayer strength={strength}>{line}</LineLayer>}
        </svg>
      }
      words={words}
    />
  );
};

const WAYS = [
  { way: LinkWay.in, words: capitalized(REFERENCE_WORDS.in) },
  { way: LinkWay.out, words: capitalized(REFERENCE_WORDS.out) },
  { way: LinkWay.both, words: 'Both ways' },
];

interface AllLines {
  /** Those in opened boxes too. */
  lines: readonly (GroupLine | FileLine)[];
}

interface LooksOnMap {
  lines: LineLook[];
  frames: FrameLook[];
}

function looksOnMap({ groups, lines }: GroupLayout, pick: PickOnGroups): LooksOnMap {
  const inBoxes = groups.map(({ group, lines: inside }) => {
    const { look, lookOfFile, lookOfCard, lookOfLine } = pick.looksOf(group);

    return {
      lines: inside?.map(lookOfLine) ?? [],
      frames: [
        look,
        ...group.files.map(lookOfFile),
        ...(inside ? group.cards.map(lookOfCard) : []),
      ],
    };
  });

  return {
    lines: [...lines.map(pick.lookOfLine), ...inBoxes.flatMap((box) => box.lines)].flatMap(
      ({ look, strength }) =>
        look === undefined || (look.state === LineState.dimmed && strength !== LineStrength.faint)
          ? []
          : look,
    ),
    frames: inBoxes.flatMap((box) => box.frames),
  };
}

function waysOf(looks: readonly (LineLook | FrameLook)[]): LinkWay[] {
  return looks.flatMap((look) => ('way' in look ? [look.way] : []));
}

function hasDimmed({ lines, frames }: LooksOnMap): boolean {
  return (
    lines.some(({ state }) => state === LineState.dimmed) ||
    frames.some(({ state }) => state === FrameState.dimmed)
  );
}

interface RestMarkProps {
  looks: LooksOnMap;
  words: string;
}

const RestMark = ({ looks, words }: RestMarkProps): JSX.Element | null =>
  hasDimmed(looks) ? (
    <LineMark look={{ state: LineState.dimmed }} strength={LineStrength.faint} words={words} />
  ) : null;

interface WithOpenBoxes {
  hasOpenBox: boolean;
}

const LinkMarks = ({
  looks,
  hasOpenBox,
}: Pick<RestMarkProps, 'looks'> & WithOpenBoxes): JSX.Element => (
  <>
    {looks.lines.some(({ state }) => state === LineState.picked) ? (
      <LineMark look={{ state: LineState.picked }} words="The line that is picked" />
    ) : null}
    {looks.frames.some(({ state }) => state === FrameState.end) ? (
      <Mark
        sample={<CardSample isEnd />}
        words={`The boxes${hasOpenBox ? ', files and cards' : ' and files'} with the code of its links`}
      />
    ) : null}
    <RestMark looks={looks} words="The rest" />
  </>
);

interface CodeMarksProps {
  looks: LooksOnMap;
  /** Whether what is picked is on the map. */
  isPlaced: boolean;
}

const CodeMarks = ({ looks, isPlaced }: CodeMarksProps): JSX.Element => {
  const ways = waysOf([...looks.lines, ...looks.frames]);
  const [furtherWay] = waysOf([
    ...looks.lines.filter(({ state }) => state === LineState.further),
    ...looks.frames.filter(isFurtherOn),
  ]);

  return (
    <>
      {WAYS.filter(({ way }) => ways.includes(way)).map(({ way, words }) => (
        <LineMark
          key={way}
          look={{ state: LineState.lit, way }}
          isStartUsed={way === LinkWay.both}
          words={words}
        />
      ))}
      {furtherWay === undefined ? null : (
        <LineMark
          look={{ state: LineState.further, way: furtherWay }}
          isStartUsed={furtherWay === LinkWay.both}
          strength={LineStrength.further}
          words="Further on, in the same colors"
        />
      )}
      <RestMark
        looks={looks}
        words={`The rest: no link with it was found${isPlaced ? '' : ', or a line only runs through it'}`}
      />
    </>
  );
};

interface PickNotesProps extends Pick<PickOnGroups, 'isWithoutSomeWords'>, AllLines, WithOpenBoxes {
  looks: LooksOnMap;
}

const PickNotes = ({
  lines,
  looks,
  hasOpenBox,
  isWithoutSomeWords,
}: PickNotesProps): JSX.Element => (
  <>
    {looks.lines.some(({ state }) => state === LineState.lit) ? (
      <p className="note">
        The numbers on the lines count the pieces of code with a link that was found. The words are
        about what is picked.{isWithoutSomeWords ? ' Some lines are without theirs.' : ''}
      </p>
    ) : null}
    {looks.frames.some(({ state }) => state === FrameState.lit) ? (
      <p className="note">
        On a file{hasOpenBox ? ' or a card' : ''}, a dot says that it references the pick, and an
        arrowhead that the pick references it.
      </p>
    ) : null}
    {lines.some(({ link }) => link.isOldUse) ? (
      <p className="note">
        While something is picked no line is red. Links that only the old code had keep their
        dashes. A line is dashed or dotted only when all its links are.
      </p>
    ) : null}
  </>
);

function isUsedBothWays({ link: { toFirst, toSecond } }: GroupLine | FileLine): boolean {
  return toFirst.length > 0 && toSecond.length > 0;
}

interface LineMarksProps extends AllLines, WithOpenBoxes {
  /** No line is red then. */
  isPicked: boolean;
}

const LineMarks = ({ lines, hasOpenBox, isPicked }: LineMarksProps): JSX.Element => {
  const most = Math.max(...lines.map(({ link }) => linkCount(link)));

  return (
    <>
      {lines.some((line) => !isUsedBothWays(line)) ? (
        <LineMark
          words={`The arrowhead points at the ${hasOpenBox ? 'box or file' : 'box'} that is referenced. At a dot the line only starts`}
        />
      ) : null}
      {lines.some(isUsedBothWays) ? (
        <LineMark isStartUsed words="Each references the other" />
      ) : null}
      {most > 1 ? <LineMark width={widthFor(most)} words="More links" /> : null}
      {lines.some(({ link }) => link.isOldUse) ? (
        <LineMark
          isOldUse
          {...(isPicked ? { look: { state: LineState.dimmed } } : {})}
          words="Links that only the old code had"
        />
      ) : null}
      {lines.some(({ link }) => link.isThrough && !link.isOldUse) ? (
        <LineMark isThrough words="Links that run through unchanged code without a card" />
      ) : null}
    </>
  );
};

type PlacedGroups = Pick<GroupLayout, 'groups'>;

function hasSquare({ groups }: PlacedGroups): boolean {
  return groups.some(({ files }) => files.some(({ squares = [] }) => squares.length > 0));
}

function hasCheckBox({ groups }: PlacedGroups): boolean {
  return groups.some(({ files }) =>
    files.some(({ file, cards }) => cards !== undefined && getChangedCards(file.cards).length > 0),
  );
}

/** Of what is on the map, whatever is marked, so that a mark never changes the legend. */
const ReviewedMarks = (layout: PlacedGroups): JSX.Element => (
  <>
    {hasSquare(layout) ? (
      <Mark
        sample={<SquareSamples />}
        words="A card with changed code in a closed file: filled once it is reviewed, with a dot when it has a warning"
      />
    ) : null}
    {hasCheckBox(layout) ? (
      <Mark
        sample={<CheckBoxSamples />}
        words="The check box for reviewed code: not yet, some of the cards of a file, or all of it"
      />
    ) : null}
  </>
);

type FileMarksProps = Pick<GroupLegendProps, 'mode'> & Pick<GroupLayout, 'groups'>;

/** Of what only an opened box shows. */
const CardMarks = ({ groups }: Pick<GroupLayout, 'groups'>): JSX.Element => {
  const cards = groups.flatMap(({ files }) => files.flatMap((file) => file.cards ?? []));
  const has = (kind: CardKind): boolean => cards.some(({ content }) => content.kind === kind);

  return (
    <>
      {cards.some(({ content }) => content.hasWarning) ? (
        <Mark
          sample={<WarningCount count={1} isNumberShown={false} />}
          words="On a card: this code has a warning"
        />
      ) : null}
      {has(CardKind.removed) ? (
        <Mark sample={<span className="removed-name">old</span>} words="Code that was removed" />
      ) : null}
      {has(CardKind.unchanged) ? (
        <Mark
          sample={<CardSample kind={MapNodeKind.unchanged} />}
          words="Unchanged code on the way"
        />
      ) : null}
    </>
  );
};

const FileMarks = ({ groups, mode }: FileMarksProps): JSX.Element => {
  const files = groups.flatMap(({ group }) => group.files);
  const isDetailed = mode === CardMode.detailed;

  return (
    <>
      <Mark sample="3" words="How many cards a file or a box has" />
      <ReviewedMarks groups={groups} />
      {files.some(({ cardsWithWarning }) => cardsWithWarning > 0) ? (
        <Mark
          sample={<WarningCount count={2} isNumberShown={isDetailed} />}
          words={`It has a card with a warning${isDetailed ? '. The number beside it says how many' : ''}`}
        />
      ) : null}
      {isDetailed ? (
        <Mark
          sample={<LineCounts lines={{ added: 3, removed: 1 }} />}
          words={`The lines added and removed in the file${groups.some(isOpenBox) ? ', or in the code of the card' : ''}`}
        />
      ) : null}
      {files.some(({ isRemoved }) => isRemoved) ? (
        <Mark
          sample={<span className="removed-name">old.ts</span>}
          words="A file of which all code was removed"
        />
      ) : null}
      {files.some(({ isUnchanged }) => isUnchanged) ? (
        <Mark
          sample={<CardSample kind={MapNodeKind.unchanged} />}
          words="A file with unchanged code only"
        />
      ) : null}
      <CardMarks groups={groups} />
    </>
  );
};

const GroupNotes = ({
  groups,
  lines,
  hasOpenBox,
}: Pick<GroupLayout, 'groups'> & AllLines & WithOpenBoxes): JSX.Element => (
  <>
    {lines.length > 0 ? (
      <p className="note">A line is red or dotted only when all its links are.</p>
    ) : null}
    <p className="note">
      Files that mostly reference each other share a box, named after one piece of code in it, as a
      rule the one that most others reference.
    </p>
    {groups.some(({ group }) => group.namedAfter === undefined) ? (
      <p className="note">
        For “Files on their own”, no link to another file on the map was found.
      </p>
    ) : null}
    <p className="note">
      Links inside a {hasOpenBox ? 'closed ' : ''}box, and inside one file, aren’t drawn.
    </p>
    {hasOpenBox ? (
      <p className="note">
        “Referenced by” on a card counts the cards on the map that reference it. “Widely used”
        counts all code.
      </p>
    ) : null}
    <p className="note">
      Not on the map: links the change removed, references that couldn’t be followed, and references
      in unchanged code around the change. Links to and from removed code are there all the same.
      Unchanged code is counted only on the way from one changed piece to the next.
    </p>
    <p className="note">
      Code past the limits of the analysis may be missing. Loading may also have stopped at code
      that has no card.
    </p>
  </>
);

interface PickMarksProps extends WithOpenBoxes {
  looks: LooksOnMap;
  pick: PickOnGroups;
}

const PickMarks = ({ looks, pick, hasOpenBox }: PickMarksProps): JSX.Element =>
  pick.isLink ? (
    <LinkMarks looks={looks} hasOpenBox={hasOpenBox} />
  ) : (
    <CodeMarks looks={looks} isPlaced={pick.spot !== undefined} />
  );

interface GroupLegendProps {
  layout: GroupLayout;
  pick: PickOnGroups | undefined;
  mode: CardMode;
  /** Whether the code of a file on the map is open beside it. */
  hasOpenFile: boolean;
  /** The id for the text that says how to move and zoom. */
  helpId: string;
}

const LegendOf = ({ layout, pick, mode, hasOpenFile, helpId }: GroupLegendProps): JSX.Element => {
  const titleId = useId();
  const keptRef = useKeptHeight();
  const { groups } = layout;
  const lines = linesOn(layout);
  const hasOpenBox = groups.some(isOpenBox);
  const looks = pick && looksOnMap(layout, pick);

  return (
    <section ref={keptRef} aria-labelledby={titleId} className="map-legend">
      <p id={helpId} className="note">
        Pick a file to read its code. Drag or scroll to move the map. Pinch, or hold Ctrl or ⌘ while
        you scroll, to zoom. On the keyboard, the arrow keys move the map. From a box or a file they
        go to the nearest one in that direction, if there is one. Press + and − to zoom, and 0 to
        see it at full size. Pick a box by its name, or a file, to see what references it and what
        it references. Escape, or a press beside the boxes, lets go. Point at a line to see which
        two {hasOpenBox ? 'boxes or files' : 'boxes'} it links, and press it to read the links
        behind it. Tab goes to the files of a box, and then to its lines. The arrow keys go from
        line to line. From the code, Escape closes that first. “Next” marks the code that is picked
        as reviewed and goes to the next that isn’t. {HOW_LONG_MARKS_LAST} “View” changes how the
        cards look, and the theme of the page. Press the round button + on a box to see its cards,
        and − to close it. On the keyboard, Enter does the same on a box that is picked.
        {hasOpenBox
          ? ' In an open box, Tab also goes to the cards of a file, and then to its lines. To mark a card or a whole file as reviewed, press its check box, or Space on it.'
          : ''}
      </p>
      <p id={titleId}>
        <b>What the marks mean</b>
      </p>
      <ul className="legend">
        <FileMarks groups={groups} mode={mode} />
        <LineMarks lines={lines} hasOpenBox={hasOpenBox} isPicked={looks !== undefined} />
        <Mark
          sample={<CardSample isOpen />}
          words={`The ${hasOpenBox ? 'file or card' : 'file'} whose code is open`}
          isHidden={!hasOpenFile}
        />
      </ul>
      <GroupNotes groups={groups} lines={lines} hasOpenBox={hasOpenBox} />
      {looks ? (
        <>
          <ul aria-label="For what is picked" className="legend">
            <PickMarks looks={looks} pick={pick} hasOpenBox={hasOpenBox} />
          </ul>
          <PickNotes
            lines={lines}
            looks={looks}
            hasOpenBox={hasOpenBox}
            isWithoutSomeWords={pick.isWithoutSomeWords}
          />
        </>
      ) : null}
    </section>
  );
};

/** The code panel changes more often than what it explains. */
export const GroupLegend = memo(LegendOf);
