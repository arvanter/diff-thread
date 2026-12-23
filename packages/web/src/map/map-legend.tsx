import { useId, type JSX } from 'react';
import { DotLegend } from '../dot-legend.js';
import { LineCounts } from '../line-counts.js';
import { isUnchanged } from '../model/code-refs.js';
import { isSharedFile } from '../model/names.js';
import { PickedKind } from '../model/paths.js';
import { MapNodeKind, type MapLink, type StoryTree } from '../model/story-tree.js';
import { ReviewedSign } from '../reviewed-sign.js';
import { PathMarks } from './path-marks.js';
import type { ShownPath } from './shown-path.js';
import { LINE_SAMPLE, LineKind, Lines } from './story-lines.js';

const LINE_WORDS: Readonly<Record<LineKind, string>> = {
  [LineKind.read]: 'Read next: the first piece uses the second',
  [LineKind.other]: 'Other uses, drawn with the button “Other links”',
};

/** A path draws those that are on it, with a line of its own. */
const LINKS_WITHOUT_PATH = 'links through unchanged code to a piece that was already read, ';
const LINKS_OFF_PATH =
  ' Off the path, links through unchanged code to a piece that was already read aren’t drawn either.';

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
  hasOpenedCard,
  hasReviewed,
}: Pick<MapLegendProps, 'hasOpenedCard' | 'hasReviewed'>): JSX.Element => (
  <>
    {Object.values(MapNodeKind).map((kind) =>
      CARD_WORDS[kind] === undefined ? null : (
        <li key={kind}>
          <span aria-hidden="true" className="card-sample" data-kind={kind} /> {CARD_WORDS[kind]}
        </li>
      ),
    )}
    {hasOpenedCard ? (
      <li>
        <span aria-hidden="true" className="card-sample" data-is-open /> The code that is open
      </li>
    ) : null}
    {hasReviewed ? (
      <li>
        <ReviewedSign /> You marked this code as reviewed
      </li>
    ) : null}
  </>
);

/** Not a link between two changed pieces, or a circle: they hold no more than their own code. */
function canBeLonger({ picked }: ShownPath): boolean {
  switch (picked.kind) {
    case PickedKind.story:
    case PickedKind.code:
      return true;
    case PickedKind.link:
      return isUnchanged(picked.from) || isUnchanged(picked.to);
    case PickedKind.circle:
      return false;
  }
}

interface LinkNotesProps extends Pick<MapLegendProps, 'shownPath'> {
  links: ReturnType<typeof linksOn>;
}

const LinkNotes = ({ links, shownPath }: LinkNotesProps): JSX.Element => (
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
      Not on the map: {shownPath === undefined ? LINKS_WITHOUT_PATH : null}links the change removed,
      and uses in unchanged code around the change. Links to and from removed code are there all the
      same. Unchanged code has a card only on the way from one changed piece to the next.
      {shownPath === undefined ? null : LINKS_OFF_PATH}
    </p>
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
  </>
);

interface MapLegendProps {
  trees: readonly StoryTree[];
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
        <CardMarks hasOpenedCard={hasOpenedCard} hasReviewed={hasReviewed} />
        {Object.values(LineKind).map((kind) => (
          <LineMark key={kind} kind={kind} words={LINE_WORDS[kind]} />
        ))}
        {links.some(({ isOldUse }) => isOldUse) ? (
          <LineMark kind={LineKind.read} isOldUse words="A use that only the old code had" />
        ) : null}
        <li>
          <LineCounts lines={{ added: 3, removed: 1 }} /> Lines added and removed
        </li>
        <li>
          <span aria-hidden="true" className="card-sample" data-has-fact={false} /> Doesn’t have
          what you picked under “Show only”
        </li>
        {shownPath === undefined ? null : <PathMarks shownPath={shownPath} />}
      </ul>
      <LinkNotes links={links} shownPath={shownPath} />
    </section>
  );
};
