import type { JSX, Ref } from 'react';
import { amountOfLines } from '../amounts.js';
import { CodeName, PlaceText } from '../code-text.js';
import { nameInWords, outsideInWords } from '../code-words.js';
import type { CodeRef } from '../model/code-refs.js';
import type { Review } from '../model/review.js';
import { Tool } from '../tool.js';
import { CHANGE_WORDS, SYMBOL_WORDS } from '../words.js';
import { ColumnTools } from './code-view.js';
import type { PanelActions } from './panel-actions.js';
import { PanelLayout, columnsIn, neighbours, openStep, type PanelState } from './panel-state.js';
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

interface PanelHeadProps {
  stories: Review['stories'];
  panel: PanelState;
  /** Of the open code. */
  parts: readonly OpenedPart[];
  actions: PanelActions;
  /** Of the heading, which gets the focus when something else opens. */
  titleRef: Ref<HTMLHeadingElement>;
}

const CodeTools = ({
  stories,
  panel,
  parts,
  actions: { open, showColumns },
}: Omit<PanelHeadProps, 'titleRef'>): JSX.Element => {
  const { previous, next } = neighbours(stories, panel);

  return (
    <div className="code-tools">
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

/** What is open and where to go from there. It stays in sight while the code scrolls. */
export const PanelHead = ({ titleRef, ...props }: PanelHeadProps): JSX.Element => {
  const { panel, actions } = props;
  const code = openStep(panel)?.code;
  const before = panel.trail.at(-2)?.code;

  return (
    <div className="panel-head">
      <div className="panel-tools">
        {code === undefined ? (
          <h2 ref={titleRef} tabIndex={-1}>
            Reading order
          </h2>
        ) : (
          <Tool onPress={actions.showOrder}>Reading order</Tool>
        )}
        {before === undefined ? null : (
          <Tool title={nameInWords(before.symbol)} onPress={actions.back}>
            Back to <CodeName symbol={before.symbol} />
          </Tool>
        )}
        <Tool onPress={actions.toggleFull}>
          {panel.layout === PanelLayout.full ? 'Back to the map' : 'Full screen'}
        </Tool>
        <Tool onPress={actions.close}>Close</Tool>
      </div>
      {code === undefined ? (
        <p className="note">Pick a piece here, or a card on the map, to read its code.</p>
      ) : (
        <>
          <h2 ref={titleRef} tabIndex={-1}>
            <CodeName symbol={code.symbol} />
          </h2>{' '}
          <p className="note">
            <PlaceText place={code.place} />
            {code.piece === undefined ? null : `, story ${String(code.piece.storyNumber)}`}
          </p>{' '}
          <p className="note">{whatItIs(code)}</p>
          <CodeTools {...props} />
        </>
      )}
    </div>
  );
};
