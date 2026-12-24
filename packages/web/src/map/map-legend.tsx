import { useId, type JSX } from 'react';
import { DotLegend } from '../dot-legend.js';
import { LineCounts } from '../line-counts.js';
import { isSharedFile } from '../model/names.js';
import { MapNodeKind, type MapLink, type StoryTree } from '../model/story-tree.js';
import { LineKind, Lines } from './story-lines.js';

const LINE_SAMPLE = { line: 'M1 7H24', head: 'M32 7l-9 -5v10z' };

const LINE_WORDS: Readonly<Record<LineKind, string>> = {
  [LineKind.read]: 'Read next: the first piece uses the second',
  [LineKind.other]: 'Other uses, drawn with the button “Other links”',
};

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

const CardMarks = ({ hasOpenedCard }: Pick<MapLegendProps, 'hasOpenedCard'>): JSX.Element => (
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
  </>
);

interface MapLegendProps {
  trees: readonly StoryTree[];
  /** Whether the code of a card is open beside the map. */
  hasOpenedCard: boolean;
  /** The id for the text that says how to move and zoom. */
  helpId: string;
}

export const MapLegend = ({ trees, hasOpenedCard, helpId }: MapLegendProps): JSX.Element => {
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
        <CardMarks hasOpenedCard={hasOpenedCard} />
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
      </ul>
      <p className="note">
        Under “Show only”, a card that has what you picked gets a thick frame. A tag never does:
        look at the card it leads to.
      </p>
      {links.some(({ from }) => isSharedFile(from.code.symbol)) ? (
        <p className="note">
          From a template or styles file that components share, an arrow means the opposite: the
          second piece uses the first.
        </p>
      ) : null}
      <p className="note">
        Not on the map: links through unchanged code to a piece that was already read, links the
        change removed, and uses in unchanged code around the change. Links to and from removed code
        are there all the same. Unchanged code has a card only on the way from one changed piece to
        the next.
      </p>
      <p className="note">
        Code past the limits of the analysis may be missing: a detailed card says where loading
        stopped. Loading may also have stopped at code that has no card.
      </p>
    </section>
  );
};
