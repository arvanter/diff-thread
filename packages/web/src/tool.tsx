import { useId, type JSX, type ReactNode, type Ref } from 'react';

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
  onPress: () => void;
  ref?: Ref<HTMLButtonElement>;
}

export const Tool = ({ children, name, title, isOn, onPress, ref }: ToolProps): JSX.Element => (
  <button
    ref={ref}
    type="button"
    className="button"
    aria-label={name}
    title={title}
    aria-pressed={isOn}
    onClick={onPress}
  >
    {children}
  </button>
);
