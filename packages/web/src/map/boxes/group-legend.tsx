import { useId, type JSX, type ReactNode } from 'react';
import { linkCount } from '../../model/group-links.js';
import { MapNodeKind } from '../../model/story-tree.js';
import { CardSample } from '../../ui/frame.js';
import { LineCounts } from '../../ui/line-counts.js';
import { CardMode } from '../card-text.js';
import { BoxLine } from './box-line.js';
import type { GroupLayout, GroupLine } from './group-layout.js';
import { LineWidth, widthFor, type DrawnLine } from './line-shape.js';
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
}

const Mark = ({ sample, words }: MarkProps): JSX.Element => (
  <li>
    <span aria-hidden="true">{sample}</span> {words}
  </li>
);

interface LineMarkProps extends Partial<Pick<DrawnLine, 'width' | 'isStartUsed'>> {
  isOldUse?: boolean;
  isThrough?: boolean;
  words: string;
}

const LineMark = ({
  words,
  isOldUse = false,
  isThrough = false,
  ...drawn
}: LineMarkProps): JSX.Element => (
  <Mark
    sample={
      <svg aria-hidden="true" {...SAMPLE_SIZE}>
        <BoxLine {...SAMPLE_LINE} {...drawn} isOldUse={isOldUse} isThrough={isThrough} />
      </svg>
    }
    words={words}
  />
);

function isUsedBothWays({ link: { toFirst, toSecond } }: GroupLine): boolean {
  return toFirst.length > 0 && toSecond.length > 0;
}

const LineMarks = ({ lines }: Pick<GroupLayout, 'lines'>): JSX.Element => {
  const most = Math.max(...lines.map(({ link }) => linkCount(link)));

  return (
    <>
      {lines.some((line) => !isUsedBothWays(line)) ? (
        <LineMark words="The arrowhead points at the box that is used. At a dot the line only starts" />
      ) : null}
      {lines.some(isUsedBothWays) ? <LineMark isStartUsed words="Each uses the other" /> : null}
      {most > 1 ? <LineMark width={widthFor(most)} words="More links" /> : null}
      {lines.some(({ link }) => link.isOldUse) ? (
        <LineMark isOldUse words="Links that only the old code had" />
      ) : null}
      {lines.some(({ link }) => link.isThrough && !link.isOldUse) ? (
        <LineMark isThrough words="Links that run through unchanged code without a card" />
      ) : null}
    </>
  );
};

type FileMarksProps = Pick<GroupLegendProps, 'mode' | 'hasOpenFile'> & Pick<GroupLayout, 'groups'>;

const FileMarks = ({ groups, mode, hasOpenFile }: FileMarksProps): JSX.Element => {
  const files = groups.flatMap(({ group }) => group.files);
  const isDetailed = mode === CardMode.detailed;

  return (
    <>
      <Mark sample="3" words="How many cards a file or a box has" />
      {files.some(({ cardsWithWarning }) => cardsWithWarning > 0) ? (
        <Mark
          sample={<WarningCount count={2} isNumberShown={isDetailed} />}
          words={`It has a card with a warning${isDetailed ? '. The number beside it says how many' : ''}`}
        />
      ) : null}
      {isDetailed ? (
        <Mark
          sample={<LineCounts lines={{ added: 3, removed: 1 }} />}
          words="The lines added and removed in the file"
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
      {hasOpenFile ? (
        <Mark sample={<CardSample isOpen />} words="The file whose code is open" />
      ) : null}
    </>
  );
};

const GroupNotes = ({ groups, lines }: Pick<GroupLayout, 'groups' | 'lines'>): JSX.Element => (
  <>
    {lines.length > 0 ? (
      <p className="note">A line is red or dotted only when all its links are.</p>
    ) : null}
    <p className="note">
      Files that mostly use each other share a box, named after one piece of code in it, as a rule
      the one that most others use.
    </p>
    {groups.some(({ group }) => group.namedAfter === undefined) ? (
      <p className="note">
        For “Files on their own”, no link to another file on the map was found.
      </p>
    ) : null}
    <p className="note">Links inside a box, and inside one file, aren’t drawn.</p>
    <p className="note">
      Not on the map: links the change removed, uses that couldn’t be followed, and uses in
      unchanged code around the change. Links to and from removed code are there all the same.
      Unchanged code is counted only on the way from one changed piece to the next.
    </p>
    <p className="note">
      Code past the limits of the analysis may be missing. Loading may also have stopped at code
      that has no card.
    </p>
  </>
);

interface GroupLegendProps {
  layout: GroupLayout;
  mode: CardMode;
  /** Whether the code of a file on the map is open beside it. */
  hasOpenFile: boolean;
  /** The id for the text that says how to move and zoom. */
  helpId: string;
}

export const GroupLegend = ({
  layout: { groups, lines },
  mode,
  hasOpenFile,
  helpId,
}: GroupLegendProps): JSX.Element => {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className="map-legend">
      <p id={helpId} className="note">
        Pick a file to read its code. Drag or scroll to move the map. Pinch, or hold Ctrl or ⌘ while
        you scroll, to zoom. On the keyboard, the arrow keys move the map. From a box or a file they
        go to the nearest one in that direction, if there is one. Press + and − to zoom, and 0 to
        see it at full size.
      </p>
      <p id={titleId}>
        <b>What the marks mean</b>
      </p>
      <ul className="legend">
        <FileMarks groups={groups} mode={mode} hasOpenFile={hasOpenFile} />
        <LineMarks lines={lines} />
      </ul>
      <GroupNotes groups={groups} lines={lines} />
    </section>
  );
};
