import { FactKind } from '@diffthread/core/types';
import type { JSX, ReactNode, Ref } from 'react';
import { amountOfLines } from '../text/amounts.js';
import { CodeLine, CodeName, PlaceText } from '../text/code-text.js';
import { nameInWords, outsideInWords } from '../text/code-words.js';
import { MapKind } from '../map/map-state.js';
import { codeKey, type CodeRef } from '../model/code-refs.js';
import type { Review } from '../model/review.js';
import { Tool } from '../ui/tool.js';
import { CHANGE_WORDS, FACT_WORDS, SYMBOL_WORDS } from '../text/words.js';
import { ColumnTools } from './code-view.js';
import { EditorTool } from './editor-tool.js';
import type { PanelActions } from './panel-actions.js';
import { PanelLayout, columnsIn, neighbours, openStep, type PanelState } from './panel-state.js';
import { ReviewedTool, type Marks } from './reviewed-tool.js';
import type { OpenedPart } from './shown-rows.js';

function whatItIs({ piece, ...code }: CodeRef): string {
  if (piece === undefined) {
    return outsideInWords(code);
  }

  const { change, lines } = piece;

  return [
    SYMBOL_WORDS[change.kind],
    CHANGE_WORDS[change.change],
    amountOfLines(lines, 'no changed line of its own'),
  ].join(', ');
}

/** What the panel shows in place of the code or the reading order. */
export interface PanelList {
  title: ReactNode;
  about: ReactNode;
  /** For a screen reader, of the part that scrolls. */
  contentName: string;
  content: JSX.Element;
}

interface PanelHeadProps {
  review: Review;
  /** Which map stands beside it. */
  mapKind: MapKind;
  panel: PanelState;
  /** Absent while there is code or the reading order. */
  list?: PanelList | undefined;
  /** Of the open code. */
  parts: readonly OpenedPart[];
  actions: PanelActions;
  marks: Marks;
  /** Of the heading, which gets the focus when something else opens. */
  titleRef: Ref<HTMLHeadingElement>;
}

const ToolsForCode = ({
  review,
  panel,
  marks,
}: Pick<PanelHeadProps, 'review' | 'panel' | 'marks'>): JSX.Element | null => {
  const { code, circle, spot } = openStep(panel) ?? {};

  return code === undefined || circle !== undefined ? null : (
    <>
      {code.piece === undefined ? null : (
        <ReviewedTool review={review} piece={code.piece} marks={marks} />
      )}
      <EditorTool toOpen={review.details.toOpen(code, spot)} />
    </>
  );
};

const CodeTools = ({
  review,
  panel,
  parts,
  marks,
  actions: { open, showColumns },
}: Omit<PanelHeadProps, 'titleRef' | 'mapKind' | 'list'>): JSX.Element => {
  const { previous, next } = neighbours(review.stories, panel);

  return (
    <div className="code-tools">
      <ToolsForCode review={review} panel={panel} marks={marks} />
      {previous === undefined ? null : (
        <Tool
          title={nameInWords(previous.change.symbol)}
          onPress={() => {
            open(previous);
          }}
        >
          Previous: <CodeName symbol={previous.change.symbol} />
        </Tool>
      )}
      {next === undefined ? null : (
        <Tool
          title={nameInWords(next.change.symbol)}
          onPress={() => {
            open(next);
          }}
        >
          Next: <CodeName symbol={next.change.symbol} />
        </Tool>
      )}
      <ColumnTools parts={parts} columns={columnsIn(panel)} onColumns={showColumns} />
    </div>
  );
};

const BackTool = ({
  panel,
  actions,
}: Pick<PanelHeadProps, 'panel' | 'actions'>): JSX.Element | null => {
  const before = panel.trail.at(-2);
  const step = openStep(panel);

  if (before === undefined) {
    return null;
  }

  if (before.circle !== undefined) {
    return <Tool onPress={actions.back}>Back to the circle</Tool>;
  }

  const isSameCode = step !== undefined && codeKey(step.code) === codeKey(before.code);

  if (isSameCode && before.link !== undefined) {
    return <Tool onPress={actions.back}>Back to the link before</Tool>;
  }

  return (
    <Tool title={nameInWords(before.code.symbol)} onPress={actions.back}>
      Back to <CodeName symbol={before.code.symbol} />
      {isSameCode && step.link !== undefined ? ' as a whole' : null}
    </Tool>
  );
};

const WhereAndWhat = ({ code }: { code: CodeRef }): JSX.Element => (
  <>
    <p className="note">
      <PlaceText place={code.place} />
      {code.piece === undefined ? null : `, story ${String(code.piece.storyNumber)}`}
    </p>{' '}
    <p className="note">{whatItIs(code)}</p>
  </>
);

/** Below the tools: what it is that the panel shows, with its title unless that is the reading order. */
const AboutShown = ({ titleRef, mapKind, list, ...props }: PanelHeadProps): JSX.Element => {
  const { code, circle } = openStep(props.panel) ?? {};

  if (list !== undefined) {
    return (
      <>
        <h2 ref={titleRef} tabIndex={-1}>
          {list.title}
        </h2>{' '}
        <p className="note">{list.about}</p>
      </>
    );
  }

  if (code === undefined) {
    return (
      <p className="note">
        Pick a piece here, or a {mapKind === MapKind.group ? 'file' : 'card'} on the map, to read
        its code.
      </p>
    );
  }

  return (
    <>
      <h2 ref={titleRef} tabIndex={-1}>
        {circle === undefined ? (
          <CodeName symbol={code.symbol} />
        ) : (
          FACT_WORDS[FactKind.circularDependency].title
        )}
      </h2>{' '}
      {circle === undefined ? (
        <WhereAndWhat code={code} />
      ) : (
        <p className="note">
          It closes at <CodeLine code={code} />
        </p>
      )}
      <CodeTools {...props} />
    </>
  );
};

/** What is open and where to go from there. */
export const PanelHead = (props: PanelHeadProps): JSX.Element => {
  const { panel, list, actions, titleRef } = props;
  const isOrder = list === undefined && openStep(panel) === undefined;

  return (
    <div className="panel-head">
      <div className="panel-tools">
        {isOrder ? (
          <h2 ref={titleRef} tabIndex={-1}>
            Reading order
          </h2>
        ) : (
          <Tool onPress={actions.showOrder}>Reading order</Tool>
        )}
        <BackTool panel={panel} actions={actions} />
        <Tool onPress={actions.toggleFull}>
          {panel.layout === PanelLayout.full ? 'Back to the map' : 'Full screen'}
        </Tool>
        <Tool onPress={actions.close}>Close</Tool>
      </div>
      <AboutShown {...props} />
    </div>
  );
};
