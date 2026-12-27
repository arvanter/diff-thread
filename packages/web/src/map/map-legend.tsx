import { useId, type JSX } from 'react';
import { DotLegend } from '../ui/dot-legend.js';
import { CardSample } from '../ui/frame.js';
import { LineCounts } from '../ui/line-counts.js';
import { isUnchanged } from '../model/code-refs.js';
import type { FolderLevel } from '../model/folders.js';
import { isSharedFile } from '../model/names.js';
import { PickedKind, pickedLink } from '../model/paths.js';
import { MapNodeKind, type MapLink, type StoryTree } from '../model/story-tree.js';
import { ReviewedSign } from '../ui/reviewed-sign.js';
import { COVERS_CHANGE } from './folder-text.js';
import { PathMarks } from './path-marks.js';
import type { ShownPath } from './shown-path.js';
import { LINE_SAMPLE, LineKind, Lines } from './story-lines.js';

const LINKS = 'Links from one folder to another: the folder they start from says how many';
const OLD_LINKS = 'Links from one folder to another that only the old code had';

const LINE_WORDS: Readonly<Record<LineKind, string>> = {
  [LineKind.read]: 'Read next: the first piece uses the second',
  [LineKind.other]: 'Other uses, drawn with the button “Other links”',
};

/** A path draws those that are on it, with a line of its own. */
const LINKS_WITHOUT_PATH = 'links through unchanged code to a piece that was already read, ';
const LINKS_OFF_PATH =
  ' Off the path, links through unchanged code to a piece that was already read aren’t drawn either.';

/** After `Not on the map: `, by story and by folder. */
const NEVER_ON_MAP =
  'links the change removed, and uses in unchanged code around the change. Links to and from removed code are there all the same. Unchanged code has a card only on the way from one changed piece to the next.';

const CARD_WORDS: Readonly<Record<MapNodeKind, string | undefined>> = {
  [MapNodeKind.changed]: undefined,
  [MapNodeKind.unchanged]: 'Unchanged code on the way',
  [MapNodeKind.tag]: 'Code that another story shows: pick it to go there',
};

interface LineMarkProps {
  kind: LineKind;
  isOldUse?: boolean;
  words: string;
}

const LineMark = ({ kind, isOldUse = false, words }: LineMarkProps): JSX.Element => (
  <li>
    <svg aria-hidden="true" className="story-lines" width={32} height={14}>
      <Lines kind={kind} links={[{ ...LINE_SAMPLE, isOldUse }]} />
    </svg>{' '}
    {words}
  </li>
);

function linksOn(trees: readonly StoryTree[]): Pick<MapLink, 'from' | 'isOldUse'>[] {
  return trees.flatMap(({ nodes, others }) => [
    ...nodes.flatMap(({ from, isOldUse }) => (from === undefined ? [] : [{ from, isOldUse }])),
    ...others,
  ]);
}

const CardMarks = ({
  level,
  hasOpenedCard,
  hasReviewed,
}: Pick<MapLegendProps, 'level' | 'hasOpenedCard' | 'hasReviewed'>): JSX.Element => (
  <>
    {Object.values(MapNodeKind).map((kind) =>
      CARD_WORDS[kind] === undefined || (level !== undefined && kind === MapNodeKind.tag) ? null : (
        <li key={kind}>
          <CardSample kind={kind} /> {CARD_WORDS[kind]}
        </li>
      ),
    )}
    {hasOpenedCard ? (
      <li>
        <CardSample isOpen /> The code that is open
      </li>
    ) : null}
    {hasReviewed ? (
      <li>
        <ReviewedSign /> You marked this code as reviewed
      </li>
    ) : null}
  </>
);

function hasUnchangedEnd(link: ReturnType<typeof pickedLink>): boolean {
  return link !== undefined && [link.from, link.to].some(isUnchanged);
}

/** Not a link between changed pieces, a circle or the links between folders or boxes: they have an end. */
function canBeLonger({ picked }: ShownPath): boolean {
  switch (picked.kind) {
    case PickedKind.story:
    case PickedKind.code:
    case PickedKind.file:
    case PickedKind.group:
      return true;
    case PickedKind.link:
    case PickedKind.groups:
      return hasUnchangedEnd(pickedLink(picked));
    case PickedKind.circle:
    case PickedKind.folders:
      return false;
  }
}

const StoryLineMarks = ({ links }: Pick<StoryNotesProps, 'links'>): JSX.Element => (
  <>
    {Object.values(LineKind).map((kind) => (
      <LineMark key={kind} kind={kind} words={LINE_WORDS[kind]} />
    ))}
    {links.some(({ isOldUse }) => isOldUse) ? (
      <LineMark kind={LineKind.read} isOldUse words="A use that only the old code had" />
    ) : null}
  </>
);

const FolderLineMarks = ({ level: { folders } }: { level: FolderLevel }): JSX.Element => {
  const uses = folders.flatMap((folder) => folder.uses);

  return (
    <>
      {[false, true]
        .filter((isOldUse) => uses.some((use) => use.isOldUse === isOldUse))
        .map((isOldUse) => (
          <LineMark
            key={String(isOldUse)}
            kind={LineKind.read}
            isOldUse={isOldUse}
            words={isOldUse ? OLD_LINKS : LINKS}
          />
        ))}
    </>
  );
};

interface StoryNotesProps extends Pick<MapLegendProps, 'shownPath'> {
  links: ReturnType<typeof linksOn>;
}

const StoryNotes = ({ links, shownPath }: StoryNotesProps): JSX.Element => (
  <>
    <p className="note">
      Under “Show only”, a card that has what you picked gets a thick frame. A tag never does: look
      at the card it leads to.
    </p>
    {links.some(({ from }) => isSharedFile(from.code.symbol)) ? (
      <p className="note">
        From a template or styles file that components share, an arrow means the opposite: the
        second piece uses the first.
      </p>
    ) : null}
    <p className="note">
      Not on the map: {shownPath === undefined ? LINKS_WITHOUT_PATH : null}
      {NEVER_ON_MAP}
      {shownPath === undefined ? null : LINKS_OFF_PATH}
    </p>
  </>
);

const FolderNotes = (): JSX.Element => (
  <>
    <p className="note">
      {COVERS_CHANGE} Each piece of code has one card here, also when several stories pass it.
    </p>
    <p className="note">Not on the map: {NEVER_ON_MAP}</p>
    <p className="note">
      The links between folders are those between two cards. Links through code without a card, and
      links inside a folder, are drawn only while you follow them.
    </p>
    <p className="note">Under “Show only”, a card that has what you picked gets a thick frame.</p>
  </>
);

interface MapLegendProps {
  trees: readonly StoryTree[];
  /** Absent while the map is by story. */
  level: FolderLevel | undefined;
  shownPath: ShownPath | undefined;
  /** Whether the code of a card is open beside the map. */
  hasOpenedCard: boolean;
  /** Whether some code is marked as reviewed. */
  hasReviewed: boolean;
  /** The id for the text that says how to move and zoom. */
  helpId: string;
}

export const MapLegend = ({
  trees,
  level,
  shownPath,
  hasOpenedCard,
  hasReviewed,
  helpId,
}: MapLegendProps): JSX.Element => {
  const titleId = useId();
  const links = linksOn(trees);

  return (
    <section aria-labelledby={titleId} className="map-legend">
      <p id={helpId} className="note">
        Pick a card to read its code. Drag or scroll to move the map. Pinch, or hold Ctrl or ⌘ while
        you scroll, to zoom. On the keyboard, the arrow keys move it, + and − zoom, and 0 shows it
        at full size.
      </p>
      <p id={titleId}>
        <b>What the marks mean</b>
      </p>
      <ul className="legend">
        <DotLegend />
        <CardMarks level={level} hasOpenedCard={hasOpenedCard} hasReviewed={hasReviewed} />
        {level === undefined ? <StoryLineMarks links={links} /> : <FolderLineMarks level={level} />}
        <li>
          <LineCounts lines={{ added: 3, removed: 1 }} /> Lines added and removed
        </li>
        <li>
          <CardSample hasFact={false} /> Doesn’t have what you picked under “Show only”
        </li>
        {shownPath === undefined ? null : <PathMarks shownPath={shownPath} />}
      </ul>
      {level === undefined ? <StoryNotes links={links} shownPath={shownPath} /> : <FolderNotes />}
      {shownPath !== undefined && canBeLonger(shownPath) ? (
        <p className="note">
          A path can be longer than what is lit: for unchanged code, the analysis doesn’t list the
          uses it couldn’t follow.
        </p>
      ) : null}
      <p className="note">
        Code past the limits of the analysis may be missing: a detailed card says where loading
        stopped. Loading may also have stopped at code that has no card.
      </p>
    </section>
  );
};
