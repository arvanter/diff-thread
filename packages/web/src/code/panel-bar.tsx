import { useState, type JSX } from 'react';
import type { Picked } from '../model/paths.js';
import { codeKey } from '../model/code-refs.js';
import type { PlacedCode } from '../model/placed-code.js';
import type { Review } from '../model/review.js';
import { countLeft } from '../model/reviewed.js';
import { formatAmountLeft } from '../text/amounts.js';
import { CodeName } from '../text/code-text.js';
import { NextTools, type GoingOnMemory } from './next-tools.js';
import { PanelLayout, openStep } from './panel-state.js';
import styles from './panel-bar.module.css';

interface PanelBarProps {
  review: Review;
  picked: Picked | undefined;
  memory: GoingOnMemory;
}

/** At the lower edge of the panel. In full screen nothing above it says which card comes next, so it is read out here. */
export const PanelBar = ({ review, picked, memory }: PanelBarProps): JSX.Element => {
  const { panel, reviewed } = memory;
  const [wentTo, setWentTo] = useState<PlacedCode>();
  const isFull = panel.layout === PanelLayout.full;
  const code = openStep(panel)?.code;
  const isThere =
    code !== undefined && wentTo !== undefined && codeKey(wentTo.node.code) === codeKey(code);

  return (
    <div className={styles.bar} data-is-panel-bar>
      <NextTools
        review={review}
        picked={picked}
        memory={memory}
        onGoTo={(card) => {
          setWentTo(isFull ? card : undefined);
        }}
      />
      {isFull ? (
        <p role="status" className="visually-hidden">
          {isThere ? <CodeName symbol={code.symbol} /> : null}
        </p>
      ) : null}
      <p className={styles.left}>{formatAmountLeft(countLeft(review, reviewed))}</p>
    </div>
  );
};
