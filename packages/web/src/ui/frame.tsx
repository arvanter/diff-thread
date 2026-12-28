import type { JSX, ReactNode } from 'react';
import type { PickedKind } from '../model/paths.js';
import { isDirect, type Reached } from '../model/reach.js';
import { MapNodeKind } from '../model/story-tree.js';
import { isDimmed } from './dimmed.js';
import { isSecondPress, keepFocusOnSecondPress } from './second-press.js';
import styles from './frame.module.css';

/** Each of the two is absent while the map doesn’t ask for it. */
export interface Marks {
  /** Whether it has what “Show only” shows. */
  hasFact: boolean | undefined;
  isOnPath: boolean | undefined;
}

export const FrameState = {
  /** Nothing is picked, or all of the box around it. */
  plain: 'plain',
  picked: 'picked',
  /** What is picked stands in it. */
  around: 'around',
  /** Linked with the pick, softer when only through other code. */
  lit: 'lit',
  /** A link of the picked line ends in it. */
  end: 'end',
  dimmed: 'dimmed',
} as const;

export type FrameState = (typeof FrameState)[keyof typeof FrameState];

export type FrameLook =
  | (Reached & { state: typeof FrameState.lit })
  | { state: Exclude<FrameState, typeof FrameState.lit> };

/** Linked with the pick only through other code. */
export function isFurtherOn<Look extends FrameLook>(
  look: Look,
): look is Extract<Look, { state: typeof FrameState.lit }> {
  return look.state === FrameState.lit && !isDirect(look);
}

/** It is blue, and nothing else takes its place. */
export function hasFrameOfPick({ state }: FrameLook): boolean {
  return state === FrameState.picked || state === FrameState.around || state === FrameState.end;
}

export function isSameLook(one: FrameLook, other: FrameLook): boolean {
  return one.state === FrameState.lit && other.state === FrameState.lit
    ? one.way === other.way && one.steps === other.steps
    : one.state === other.state;
}

export const PLAIN = { state: FrameState.plain } as const satisfies FrameLook;

interface FrameProps {
  children: ReactNode;
  /** Absent on a map that doesn’t show what is linked with a pick. A group is plain then. */
  look?: FrameLook;
  /** Where the map counted it to be, in the nearest part around it that is positioned. */
  place: { left: number; top: number; width: number; height: number };
}

export const CardKind = { ...MapNodeKind, removed: 'removed' } as const;

export type CardKind = (typeof CardKind)[keyof typeof CardKind];

type LookAttributes = Partial<Record<`data-${string}`, boolean | string | undefined>>;

function attributesOf(look: FrameLook | undefined): LookAttributes {
  return look === undefined
    ? {}
    : {
        'data-shows-links': true,
        'data-is-picked': look.state === FrameState.picked,
        'data-is-around': look.state === FrameState.around,
        'data-is-end': look.state === FrameState.end,
        'data-lit': look.state === FrameState.lit ? look.way : undefined,
        'data-is-further': isFurtherOn(look),
      };
}

const NO_MARKS: Marks = { hasFact: undefined, isOnPath: undefined };

/** While something is picked, the pick alone says what is dimmed. */
function isLeftOut({ hasFact, isOnPath }: Marks, look: FrameLook = PLAIN): boolean {
  return look.state === FrameState.plain
    ? isDimmed(hasFact, isOnPath)
    : look.state === FrameState.dimmed;
}

interface CardFrameProps extends FrameProps, Marks {
  id: string;
  name: string;
  kind: CardKind;
  /** Whether the panel shows it. */
  isOpen: boolean;
  /** The id of what says more about it. */
  describedBy: string | undefined;
  onPress: () => void;
  onFocus: (card: Element) => void;
}

export const CardFrame = ({
  children,
  id,
  name,
  kind,
  place: { left, top, width, height },
  hasFact,
  isOnPath,
  isOpen,
  describedBy,
  look,
  onPress,
  onFocus,
}: CardFrameProps): JSX.Element => (
  <button
    type="button"
    id={id}
    className={styles.card}
    style={{ left, top, width, height }}
    aria-label={name}
    aria-describedby={describedBy}
    aria-current={isOpen ? true : undefined}
    data-kind={kind}
    data-has-fact={hasFact}
    data-is-on-path={isOnPath}
    data-is-dimmed={isLeftOut({ hasFact, isOnPath }, look)}
    {...attributesOf(look)}
    onMouseDown={keepFocusOnSecondPress}
    onClick={(event) => {
      if (!isSecondPress(event)) {
        onPress();
      }
    }}
    onFocus={({ currentTarget }) => {
      onFocus(currentTarget);
    }}
  >
    {children}
  </button>
);

export const BoxKind = {
  story: 'story',
  folder: 'folder',
  group: 'group',
  /** In an opened group. */
  file: 'file',
} as const;

export type BoxKind = (typeof BoxKind)[keyof typeof BoxKind];

interface BoxFrameProps extends FrameProps, Marks {
  kind: typeof BoxKind.story | typeof BoxKind.folder;
  /** Whether it shows what is in it. */
  isOpen: boolean;
}

/** An open one leaves both marks to the cards in it. */
export const BoxFrame = ({
  children,
  kind,
  place: { left, top, width, height },
  hasFact,
  isOnPath,
  isOpen,
  look,
}: BoxFrameProps): JSX.Element => (
  <div
    className={styles.box}
    style={{ left, top, width, height }}
    data-kind={kind}
    data-open={isOpen}
    data-has-fact={isOpen ? undefined : hasFact}
    data-is-on-path={isOpen ? undefined : isOnPath}
    data-is-dimmed={isLeftOut(isOpen ? NO_MARKS : { hasFact, isOnPath }, look)}
    {...attributesOf(look)}
  >
    {children}
  </div>
);

interface GroupFrameProps extends FrameProps {
  kind?: typeof BoxKind.group | typeof BoxKind.file;
  /** What all the code in a file is: only removed or unchanged code gives it another look. */
  holds?: CardKind;
  /** Not when the button that picks the box has it. */
  id: string | undefined;
  name: string;
}

/** The box of a group of files, which is always open, or of an opened file in it. */
export const GroupFrame = ({
  children,
  kind = BoxKind.group,
  holds,
  id,
  name,
  place: { left, top, width, height },
  look = PLAIN,
}: GroupFrameProps): JSX.Element => (
  <div
    role="group"
    id={id}
    className={styles.box}
    style={{ left, top, width, height }}
    aria-label={name}
    data-kind={kind}
    data-holds={holds}
    data-is-dimmed={isLeftOut(NO_MARKS, look)}
    {...attributesOf(look)}
  >
    {children}
  </div>
);

interface CardSampleProps extends Partial<Marks> {
  kind?: MapNodeKind;
  isOpen?: boolean;
  /** Whether a link that is picked ends in it. */
  isEnd?: boolean;
  /** What the path starts from. One that is on a path needs it for its color. */
  picked?: PickedKind;
}

/** For a legend, with the words for it beside it. */
export const CardSample = ({
  kind,
  hasFact,
  isOnPath,
  isOpen,
  isEnd,
  picked,
}: CardSampleProps): JSX.Element => (
  <span
    aria-hidden="true"
    className={styles.sample}
    data-kind={kind}
    data-has-fact={hasFact}
    data-is-on-path={isOnPath}
    data-is-open={isOpen}
    data-is-end={isEnd}
    data-picked={picked}
  />
);
