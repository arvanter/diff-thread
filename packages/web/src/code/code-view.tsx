import type { JSX } from 'react';
import { fileKey } from '../model/repo-files.js';
import { Tool, Tools } from '../ui/tool.js';
import { FileView, canBeSideBySide, type FileViewProps } from './file-view.js';
import type { OpenedPart, ShownRows } from './shown-rows.js';
import { Columns } from './table-rows.js';

interface ColumnToolsProps {
  parts: readonly OpenedPart[];
  columns: Columns;
  onColumns: (columns: Columns) => void;
}

export interface CodeViewProps
  extends Omit<ColumnToolsProps, 'onColumns'>, Omit<FileViewProps, 'part' | 'isNamed' | 'shown'> {
  /** The path of a file that the page names already. */
  namedPath: string;
  /** Left out where the page has the buttons for it in another place. */
  onColumns?: ColumnToolsProps['onColumns'];
  shown: ShownRows;
}

const COLUMN_WORDS: Readonly<Record<Columns, string>> = {
  [Columns.one]: 'One column',
  [Columns.two]: 'Side by side',
};

/** Not there for code that is the same on both sides, or that only one side has. */
export const ColumnTools = ({ parts, columns, onColumns }: ColumnToolsProps): JSX.Element | null =>
  parts.some(({ file }) => canBeSideBySide(file)) ? (
    <Tools title="Code">
      {Object.values(Columns).map((value) => (
        <Tool
          key={value}
          isOn={columns === value}
          onPress={() => {
            onColumns(value);
          }}
        >
          {COLUMN_WORDS[value]}
        </Tool>
      ))}
    </Tools>
  ) : null;

export const CodeView = ({
  parts,
  namedPath,
  columns,
  onColumns,
  shown,
  ...rest
}: CodeViewProps): JSX.Element => (
  <div className="code-view">
    {onColumns === undefined ? null : (
      <ColumnTools parts={parts} columns={columns} onColumns={onColumns} />
    )}
    {parts.map((part) => (
      <FileView
        key={fileKey(part.file)}
        part={part}
        columns={columns}
        isNamed={parts.length > 1 || part.file.filePath !== namedPath}
        shown={shown.get(part.file)}
        {...rest}
      />
    ))}
  </div>
);
