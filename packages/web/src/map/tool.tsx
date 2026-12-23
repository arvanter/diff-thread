import { useId, type JSX, type ReactNode } from 'react';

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
  /** Only for a button that stays on or off. */
  isOn?: boolean;
  onPress: () => void;
}

export const Tool = ({ children, name, isOn, onPress }: ToolProps): JSX.Element => (
  <button type="button" className="button" aria-label={name} aria-pressed={isOn} onClick={onPress}>
    {children}
  </button>
);
