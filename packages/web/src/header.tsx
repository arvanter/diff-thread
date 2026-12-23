import type { JSX, ReactNode } from 'react';

export const Header = ({ children }: { children?: ReactNode }): JSX.Element => (
  <header className="app-header">
    <div className="app-name">DiffThread</div>
    {children}
  </header>
);
