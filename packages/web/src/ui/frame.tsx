import type { JSX, ReactNode } from 'react';
import type { PickedKind } from '../model/paths.js';
import { MapNodeKind } from '../model/story-tree.js';
import { isDimmed } from './dimmed.js';
import styles from './frame.module.css';

/** Each of the two is absent while the map doesn’t ask for it. */
export interface Marks {
  /** Whether it has what “Show only” shows. */
  hasFact: boolean | undefined;
  isOnPath: boolean | undefined;
}

interface FrameProps {
  children: ReactNode;
  /** Where the map counted it to be, in the nearest part around it that is positioned. */
  place: { left: number; top: number; width: number; height: number };
}

export const CardKind = { ...MapNodeKind, removed: 'removed' } as const;

export type CardKind = (typeof CardKind)[keyof typeof CardKind];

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
    data-is-dimmed={isDimmed(hasFact, isOnPath)}
    onClick={onPress}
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
} as const;

export type BoxKind = (typeof BoxKind)[keyof typeof BoxKind];

interface BoxFrameProps extends FrameProps, Marks {
  kind: Exclude<BoxKind, typeof BoxKind.group>;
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
}: BoxFrameProps): JSX.Element => (
  <div
    className={styles.box}
    style={{ left, top, width, height }}
    data-kind={kind}
    data-open={isOpen}
    data-has-fact={isOpen ? undefined : hasFact}
    data-is-on-path={isOpen ? undefined : isOnPath}
    data-is-dimmed={!isOpen && isDimmed(hasFact, isOnPath)}
  >
    {children}
  </div>
);

interface GroupFrameProps extends FrameProps {
  id: string;
  name: string;
}

/** The box of a group of files, which is always open. */
export const GroupFrame = ({
  children,
  id,
  name,
  place: { left, top, width, height },
}: GroupFrameProps): JSX.Element => (
  <div
    role="group"
    id={id}
    className={styles.box}
    style={{ left, top, width, height }}
    aria-label={name}
    data-kind={BoxKind.group}
  >
    {children}
  </div>
);

interface CardSampleProps extends Partial<Marks> {
  kind?: MapNodeKind;
  isOpen?: boolean;
  /** What the path starts from. One that is on a path needs it for its color. */
  picked?: PickedKind;
}

/** For a legend, with the words for it beside it. */
export const CardSample = ({
  kind,
  hasFact,
  isOnPath,
  isOpen,
  picked,
}: CardSampleProps): JSX.Element => (
  <span
    aria-hidden="true"
    className={styles.sample}
    data-kind={kind}
    data-has-fact={hasFact}
    data-is-on-path={isOnPath}
    data-is-open={isOpen}
    data-picked={picked}
  />
);
