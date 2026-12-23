import { render, screen, within } from '@testing-library/react';
import { useState, type JSX } from 'react';
import { CodeView, type CodeViewProps } from '../../src/code/code-view.js';
import type { OpenedPart, ShownRows } from '../../src/code/shown-rows.js';
import { Columns } from '../../src/code/table-rows.js';
import type { CodeRow } from '../../src/model/code-rows.js';
import { textOf } from './page-text.js';

type ShownCodeProps = Partial<CodeViewProps> & Pick<CodeViewProps, 'parts'>;

/** The code view with what the reviewer picks in it, as the page keeps it. */
const ShownCode = ({ columns: atFirst = Columns.one, ...props }: ShownCodeProps): JSX.Element => {
  const [columns, setColumns] = useState(atFirst);
  const [shown, setShown] = useState<ShownRows>(new Map());
  const [wholeLines, setWholeLines] = useState<ReadonlySet<CodeRow>>(new Set());

  return (
    <CodeView
      namedPath="src/pay.ts"
      columns={columns}
      onColumns={setColumns}
      shown={shown}
      onShow={(file, rows) => {
        setShown(new Map([[file, rows]]));
      }}
      onReset={() => {
        setShown(new Map());
      }}
      wholeLines={wholeLines}
      onShowWholeLine={(line) => {
        setWholeLines(new Set([...wholeLines, line]));
      }}
      {...props}
    />
  );
};

export function showCode(
  parts: readonly OpenedPart[],
  rest: Partial<CodeViewProps> = {},
): HTMLElement {
  return render(<ShownCode parts={parts} {...rest} />).container;
}

/** The text of every cell, row by row, without the column heads. */
export function cells(table: HTMLElement = screen.getByRole('table')): string[][] {
  return within(table)
    .getAllByRole('row')
    .map((row) => within(row).queryAllByRole('cell').map(textOf))
    .filter((row) => row.length > 0);
}

export function heads(): string[] {
  return screen.getAllByRole('columnheader').map(textOf);
}
