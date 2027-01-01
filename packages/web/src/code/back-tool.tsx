import type { JSX, ReactNode } from 'react';
import { codeKey } from '../model/code-refs.js';
import { CodeName } from '../text/code-text.js';
import { nameInWords } from '../text/code-words.js';
import { Icon, IconSign } from '../ui/icons.js';
import { Tool } from '../ui/tool.js';
import type { PanelActions } from './panel-actions.js';
import { openStep, type PanelState } from './panel-state.js';

interface WayBack {
  /** In full, for a screen reader. */
  name: string;
  /** What stands behind the arrow. */
  words: ReactNode;
  /** All of the words, where they can be cut off. */
  title?: string;
}

function getWayBack(panel: PanelState): WayBack | undefined {
  const before = panel.trail.at(-2);
  const step = openStep(panel);

  if (before === undefined) {
    return step === undefined || panel.openLine === undefined
      ? undefined
      : { name: 'Back to the links', words: 'Links' };
  }

  if (before.circle !== undefined) {
    return { name: 'Back to the circle', words: 'Circle' };
  }

  const isSameCode = step !== undefined && codeKey(step.code) === codeKey(before.code);

  if (isSameCode && before.link !== undefined) {
    return { name: 'Back to the link before', words: 'Link' };
  }

  const { symbol } = before.code;
  const title = nameInWords(symbol);
  const isWhole = isSameCode && step.link !== undefined;

  return {
    name: `Back to ${title}${isWhole ? ' as a whole' : ''}`,
    words: <CodeName symbol={symbol} />,
    title,
  };
}

interface BackToolProps {
  panel: PanelState;
  onBack: PanelActions['back'];
}

/** To what was open before, when a link led here. */
export const BackTool = ({ panel, onBack }: BackToolProps): JSX.Element | null => {
  const way = getWayBack(panel);

  return way === undefined ? null : (
    <Tool
      name={way.name}
      {...(way.title === undefined ? {} : { title: way.title })}
      onPress={onBack}
    >
      <Icon sign={IconSign.wayBack} />
      {way.words}
    </Tool>
  );
};
