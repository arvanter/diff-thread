import { useId, type JSX, type MouseEvent, type ReactNode, type Ref } from 'react';

interface ToolsProps {
  title: string;
  children: ReactNode;
}

export const Tools = ({ title, children }: ToolsProps): JSX.Element => {
  const titleId = useId();

  return (
    <div role="group" aria-labelledby={titleId} className="tools">
      <span id={titleId} className="note">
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
  /** Only for a button that stays on or off. */
  isOn?: boolean;
  /** Can still be reached, so that the reader finds out why. */
  isOff?: boolean;
  /** The id of what says more about it. */
  describedBy?: string;
  /** Absent only for a button that is off. */
  onPress?: (event: MouseEvent) => void;
  ref?: Ref<HTMLButtonElement>;
}

export const Tool = ({
  children,
  name,
  title,
  isOn,
  isOff = false,
  describedBy,
  onPress,
  ref,
}: ToolProps): JSX.Element => (
  <button
    ref={ref}
    type="button"
    className="button"
    aria-label={name}
    title={title}
    aria-pressed={isOn}
    aria-disabled={isOff ? true : undefined}
    aria-describedby={describedBy}
    onClick={isOff ? undefined : onPress}
  >
    {children}
  </button>
);
