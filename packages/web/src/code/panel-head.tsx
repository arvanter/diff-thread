import { FactKind } from '@diffthread/core/types';
import { useId, type JSX, type ReactNode, type Ref } from 'react';
import { MapKind } from '../map/map-state.js';
import type { CodeRef } from '../model/code-refs.js';
import type { Review } from '../model/review.js';
import { amountOfLines } from '../text/amounts.js';
import { CodeLine, CodeName, PlaceText } from '../text/code-text.js';
import { kindInWords } from '../text/code-words.js';
import { FACT_WORDS } from '../text/words.js';
import { IconButton } from '../ui/icon-button.js';
import { IconSign } from '../ui/icons.js';
import { BackTool } from './back-tool.js';
import { EditorTool, EditorWords, useEditor } from './editor-tool.js';
import type { PanelActions } from './panel-actions.js';
import { PanelLayout, openStep, type PanelState } from './panel-state.js';
import { ReviewedTool, type Marks } from './reviewed-tool.js';
import styles from './panel-head.module.css';

function whatItIs(code: CodeRef): string {
  const kind = kindInWords(code);

  return code.piece === undefined
    ? kind
    : `${kind}, ${amountOfLines(code.piece.lines, 'no changed line of its own')}`;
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
  list: PanelList | undefined;
  actions: PanelActions;
  marks: Marks;
  /** Of the heading, which gets the focus when something else opens. */
  titleRef: Ref<HTMLHeadingElement>;
}

const WhereAndWhat = ({ code }: { code: CodeRef }): JSX.Element => (
  <>
    <PlaceText place={code.place} />
    {code.piece === undefined ? null : `, story ${String(code.piece.storyNumber)}`}{' '}
    <span className={styles.what}>{whatItIs(code)}</span>
  </>
);

function getTitleAndAbout({
  panel,
  list,
  mapKind,
}: Pick<PanelHeadProps, 'panel' | 'list' | 'mapKind'>): Pick<PanelList, 'title' | 'about'> {
  const { code, circle } = openStep(panel) ?? {};

  if (list !== undefined) {
    return list;
  }

  if (code === undefined) {
    const onMap = mapKind === MapKind.group ? 'file' : 'card';

    return {
      title: 'Reading order',
      about: `Pick a piece here, or a ${onMap} on the map, to read its code.`,
    };
  }

  return circle === undefined
    ? { title: <CodeName symbol={code.symbol} />, about: <WhereAndWhat code={code} /> }
    : {
        title: FACT_WORDS[FactKind.circularDependency].title,
        about: (
          <>
            It closes at <CodeLine code={code} />
          </>
        ),
      };
}

interface PanelButtonsProps extends Pick<PanelHeadProps, 'panel' | 'list' | 'actions'> {
  /** The button for the editor, where there is code to open. */
  children: ReactNode;
}

const PanelButtons = ({ panel, list, actions, children }: PanelButtonsProps): JSX.Element => {
  const isFull = panel.layout === PanelLayout.full;

  return (
    <div className={styles.buttons}>
      {children}
      <IconButton
        icon={IconSign.list}
        name="Reading order"
        isBare
        isOn={list === undefined && openStep(panel) === undefined}
        onPress={actions.showOrder}
      />
      <IconButton
        icon={isFull ? IconSign.notFull : IconSign.full}
        name={isFull ? 'Back to the map' : 'Full screen'}
        isBare
        onPress={actions.toggleFull}
      />
      <IconButton icon={IconSign.close} name="Close" isBare onPress={actions.close} />
    </div>
  );
};

/** What is open and where to go from there. */
export const PanelHead = ({
  review,
  mapKind,
  panel,
  list,
  actions,
  marks,
  titleRef,
}: PanelHeadProps): JSX.Element => {
  const { code, circle, spot } = openStep(panel) ?? {};
  const ownCode = list === undefined && circle === undefined ? code : undefined;
  const editor = useEditor(ownCode && review.details.toOpen(ownCode, spot));
  const editorWordsId = useId();
  const { title, about } = getTitleAndAbout({ panel, list, mapKind });

  return (
    <div className={styles.head}>
      <div className={styles.top}>
        <div className={styles.name}>
          <BackTool panel={panel} onBack={actions.back} />
          <h2 ref={titleRef} tabIndex={-1}>
            {title}
          </h2>{' '}
        </div>
        <PanelButtons panel={panel} list={list} actions={actions}>
          {editor === undefined ? null : <EditorTool editor={editor} wordsId={editorWordsId} />}
        </PanelButtons>
      </div>
      <div className={styles.about}>
        <p className="note">{about}</p>{' '}
        {ownCode?.piece === undefined ? null : <ReviewedTool piece={ownCode.piece} marks={marks} />}
      </div>
      {editor === undefined ? null : <EditorWords id={editorWordsId} editor={editor} />}
    </div>
  );
};
