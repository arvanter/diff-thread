import { useId, type JSX, type MouseEvent, type ReactNode, type Ref } from 'react';
import styles from './tool.module.css';

interface ToolsProps {
  title: string;
  /** Where the buttons say enough for a reader who sees them. */
  isTitleUnseen?: boolean;
  children: ReactNode;
}

export const Tools = ({ title, isTitleUnseen = false, children }: ToolsProps): JSX.Element => {
  const titleId = useId();

  return isTitleUnseen ? (
    <div role="group" aria-label={title} className={styles.tools}>
      {children}
    </div>
  ) : (
    <div role="group" aria-labelledby={titleId} className={styles.tools}>
      <span id={titleId} className={styles.title}>
        {title}
      </span>
      {children}
    </div>
  );
};

interface ToolProps {
  children: ReactNode;
  /** Its name, where the text on it doesn't say enough. */
  name?: string;
  /** All of a text on it that can be cut off. */
  title?: string;
  /** For a row that is too low for a button. */
  isSmall?: boolean;
  /** Only for a small one with a width: its words start at the left and are cut off at the end. */
  isFullRow?: boolean;
  /** Only for a button that stays on or off. */
  isOn?: boolean;
  /** Can still be reached, so that the reader finds out why. */
  isOff?: boolean;
  /** Can still be pressed. One that is on doesn't look dimmed. */
  isDimmed?: boolean;
  /** Where something else counted it to be, in the nearest part around it that is positioned. */
  place?: { left: number; top: number; width?: number; height?: number };
  /** The id of what says more about it. */
  describedBy?: string;
  /** Absent only for a button that is off. */
  onPress?: (event: MouseEvent) => void;
  onFocus?: (button: Element) => void;
  ref?: Ref<HTMLButtonElement>;
}

export const Tool = ({
  children,
  name,
  title,
  isSmall = false,
  isFullRow,
  isOn,
  isOff = false,
  isDimmed,
  place,
  describedBy,
  onPress,
  onFocus,
  ref,
}: ToolProps): JSX.Element => (
  <button
    ref={ref}
    type="button"
    className={styles.button}
    style={place}
    data-size={isSmall ? 'small' : undefined}
    data-is-full-row={isFullRow}
    data-is-dimmed={isDimmed}
    data-is-placed={place === undefined ? undefined : true}
    aria-label={name}
    title={title}
    aria-pressed={isOn}
    aria-disabled={isOff ? true : undefined}
    aria-describedby={describedBy}
    onClick={isOff ? undefined : onPress}
    onFocus={({ currentTarget }) => {
      onFocus?.(currentTarget);
    }}
  >
    {children}
  </button>
);

/** As large as the button that it stands for, so that nothing moves when that comes or goes. */
export const RoomForTool = ({ children }: Pick<ToolProps, 'children'>): JSX.Element => (
  <span aria-hidden="true" className={styles.button} data-is-room>
    {children}
  </span>
);

/** As much room as a tool with the longest words that it can have. */
export const RoomForWords = ({ children }: Pick<ToolProps, 'children'>): JSX.Element => (
  <span aria-hidden="true" className={styles.button} data-is-place-kept>
    {children}
  </span>
);

interface MainLinkProps {
  children: ReactNode;
  href: string;
  onPress: (event: MouseEvent) => void;
}

/** The main button, where the next step of a view leads to another section. */
export const MainLink = ({ children, href, onPress }: MainLinkProps): JSX.Element => (
  <a href={href} className={styles.button} data-is-main onClick={onPress}>
    {children}
  </a>
);
