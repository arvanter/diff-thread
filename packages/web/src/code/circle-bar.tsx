import type { JSX } from 'react';
import { TextWithNames } from '../text/code-text.js';
import { circlePath } from '../text/code-words.js';
import type { CodeRef } from '../model/code-refs.js';
import { PickedKind } from '../model/paths.js';
import { OpenCodeTool, StepTools } from './bar-tools.js';
import type { PanelActions } from './panel-actions.js';

interface CircleBarProps {
  circle: readonly CodeRef[];
  /** Where it closes. */
  code: CodeRef;
  /** All that close at the same code. */
  circles: readonly (readonly CodeRef[])[];
  /** Whether it is read out, where nothing above the map says which circle comes next. */
  isReadOut: boolean;
  actions: Pick<PanelActions, 'follow' | 'goToCircle'>;
}

/** The circle that is open, and how to go on from there. */
export const CircleBar = ({
  circle,
  code,
  circles,
  isReadOut,
  actions,
}: CircleBarProps): JSX.Element => {
  const number = circles.indexOf(circle) + 1;

  return (
    <div role="group" aria-label="The circle" className="link-bar" data-picked={PickedKind.circle}>
      <p {...(isReadOut ? { 'aria-live': 'polite', 'aria-atomic': true } : {})}>
        <b>
          <TextWithNames words={circlePath(circle)} />
        </b>
        {circles.length < 2 ? null : `: circle ${String(number)} of ${String(circles.length)}`}.
      </p>
      {circles.length < 2 ? null : <StepTools name="circle" onTurn={actions.goToCircle} />}
      <OpenCodeTool code={code} onOpen={actions.follow} />
    </div>
  );
};
