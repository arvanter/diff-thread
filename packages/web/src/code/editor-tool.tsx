import { useContext, useState, type JSX } from 'react';
import { pathAndLine } from '../text/code-words.js';
import { EditorContext, cannotBeOpened, type Editor } from '../host/editor.js';
import type { EditorTarget, NoTarget } from '../model/editor-target.js';
import { RefusedError } from '../host/review-host.js';
import { IconButton } from '../ui/icon-button.js';
import { IconSign } from '../ui/icons.js';
import { EditorNews, NewsWords, WHY_OFF, type WhyOff } from './editor-words.js';

const TEXT = 'Open in editor';

function whyOff(toOpen: EditorTarget | NoTarget, { stateOf }: Editor): WhyOff | undefined {
  if (typeof toOpen === 'string') {
    return toOpen;
  }

  const state = stateOf(toOpen.number);

  return cannotBeOpened(state) ? state : undefined;
}

/** The button for one file and line, and what there is to say of it. */
export interface EditorAtCode {
  target?: EditorTarget;
  whyOff?: WhyOff;
  news?: EditorNews;
  onPress: () => void;
}

interface Asked {
  /** The file and line that the editor was asked to open, or why there is none. */
  of: string;
  news?: EditorNews;
}

function getTargetKey(toOpen: EditorTarget | NoTarget | undefined): string {
  return typeof toOpen === 'object'
    ? `${String(toOpen.number)}:${String(toOpen.line)}`
    : String(toOpen);
}

/** Starts anew for another file or line, so that a late answer is never said of other code. */
export function useEditor(toOpen: EditorTarget | NoTarget | undefined): EditorAtCode | undefined {
  const editor = useContext(EditorContext);
  const of = getTargetKey(toOpen);
  const [asked, setAsked] = useState<Asked>({ of });

  if (asked.of !== of) {
    setAsked({ of });
  }

  const open = async (target: EditorTarget): Promise<void> => {
    const asking: Asked = { of, news: EditorNews.asking };

    const answer = (news: EditorNews): void => {
      setAsked((now) => (now === asking ? { of, news } : now));
    };

    setAsked(asking);

    try {
      answer(await editor.open(target));
    } catch (error) {
      answer(error instanceof RefusedError ? EditorNews.refused : EditorNews.noAnswer);
    }
  };

  if (toOpen === undefined) {
    return undefined;
  }

  const target = typeof toOpen === 'string' ? undefined : toOpen;
  const reason = whyOff(toOpen, editor);

  return {
    ...(target === undefined ? {} : { target }),
    ...(reason === undefined ? {} : { whyOff: reason }),
    ...(asked.news === undefined ? {} : { news: asked.news }),
    onPress: () => {
      if (target !== undefined && asked.news !== EditorNews.asking) {
        void open(target);
      }
    },
  };
}

interface EditorToolProps {
  editor: EditorAtCode;
  /** The id of its `EditorWords`. */
  wordsId: string;
}

export const EditorTool = ({
  editor: { target, whyOff: reason, onPress },
  wordsId,
}: EditorToolProps): JSX.Element => (
  <IconButton
    icon={IconSign.editor}
    name={target === undefined ? TEXT : `${TEXT}: ${pathAndLine(target)}`}
    isBare
    isOff={reason !== undefined}
    {...(reason === undefined ? {} : { more: WHY_OFF[reason] })}
    describedBy={wordsId}
    onPress={onPress}
  />
);

interface EditorWordsProps {
  id: string;
  editor: EditorAtCode;
}

/** Why the button is off, which a reader who sees it has beside the button, or what came of a press. */
export const EditorWords = ({
  id,
  editor: { target, whyOff: reason, news },
}: EditorWordsProps): JSX.Element => (
  <p
    id={id}
    className={reason === undefined ? 'note editor-words' : 'visually-hidden editor-words'}
    aria-live="polite"
  >
    {reason === undefined ? null : WHY_OFF[reason]}
    {reason !== undefined || news === undefined || target === undefined ? null : (
      <NewsWords news={news} target={target} />
    )}
  </p>
);
