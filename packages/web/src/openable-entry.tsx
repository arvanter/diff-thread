import { useState, type JSX, type ReactNode } from 'react';

interface OpenableEntryProps {
  name: ReactNode;
  /** What the entry always says, after its name. */
  children: ReactNode;
  /** What opens below it. */
  code: ReactNode;
}

/** An item of a list whose name is a button that opens its code. */
export const OpenableEntry = ({ name, children, code }: OpenableEntryProps): JSX.Element => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <li>
      <button
        type="button"
        className="text-link"
        aria-expanded={isOpen}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
      >
        {name}
      </button>
      {children}
      {isOpen ? <div className="listed-code">{code}</div> : null}
    </li>
  );
};
