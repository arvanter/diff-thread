import { useContext, useId, useState, type JSX } from 'react';
import { pathAndLine } from '../text/code-words.js';
import { EditorContext, cannotBeOpened, type Editor } from '../host/editor.js';
import type { EditorTarget, NoTarget } from '../model/editor-target.js';
import { RefusedError } from '../host/review-host.js';
import { Tool } from '../ui/tool.js';
import { EditorNews, NewsWords, WHY_OFF, type WhyOff } from './editor-words.js';

const TEXT = 'Open in editor';

function whyOff(toOpen: EditorTarget | NoTarget, { stateOf }: Editor): WhyOff | undefined {
  if (typeof toOpen === 'string') {
    return toOpen;
  }

  const state = stateOf(toOpen.number);

  return cannotBeOpened(state) ? state : undefined;
}

interface EditorToolProps {
  toOpen: EditorTarget | NoTarget;
}

const ToolAndWords = ({ toOpen }: EditorToolProps): JSX.Element => {
  const editor = useContext(EditorContext);
  const [news, setNews] = useState<EditorNews>();
  const wordsId = useId();
  const target = typeof toOpen === 'string' ? undefined : toOpen;
  const reason = whyOff(toOpen, editor);

  const open = async (place: EditorTarget): Promise<void> => {
    setNews(EditorNews.asking);

    try {
      setNews(await editor.open(place));
    } catch (error) {
      setNews(error instanceof RefusedError ? EditorNews.refused : EditorNews.noAnswer);
    }
  };

  return (
    <>
      <Tool
        {...(target === undefined ? {} : { name: `${TEXT}: ${pathAndLine(target)}` })}
        isOff={reason !== undefined}
        describedBy={wordsId}
        onPress={() => {
          if (target !== undefined && news !== EditorNews.asking) {
            void open(target);
          }
        }}
      >
        {TEXT}
      </Tool>
      <p id={wordsId} className="note tool-words editor-words" aria-live="polite">
        {reason === undefined ? null : WHY_OFF[reason]}
        {reason !== undefined || news === undefined || target === undefined ? null : (
          <NewsWords news={news} target={target} />
        )}
      </p>
    </>
  );
};

/** Starts anew for another file or line, so that a late answer is never said of other code. */
export const EditorTool = ({ toOpen }: EditorToolProps): JSX.Element => (
  <ToolAndWords
    key={typeof toOpen === 'string' ? toOpen : `${String(toOpen.number)}:${String(toOpen.line)}`}
    toOpen={toOpen}
  />
);
