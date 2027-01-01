import type { JSX } from 'react';
import { fileKey } from '../model/repo-files.js';
import { IconButton } from '../ui/icon-button.js';
import { IconSign } from '../ui/icons.js';
import { Joined } from '../ui/joined.js';
import { FileView, canBeSideBySide, type FileViewProps } from './file-view.js';
import type { OpenedPart, ShownRows } from './shown-rows.js';
import { Columns } from './table-rows.js';

interface ColumnToolsProps {
  parts: readonly OpenedPart[];
  columns: Columns;
  onColumns: (columns: Columns) => void;
}

export interface CodeViewProps
  extends ColumnToolsProps, Omit<FileViewProps, 'part' | 'isNamed' | 'shown' | 'tools'> {
  /** The path of a file that the page names already. */
  namedPath: string;
  shown: ShownRows;
}

const COLUMN_ICONS: Readonly<Record<Columns, IconSign>> = {
  [Columns.one]: IconSign.oneColumn,
  [Columns.two]: IconSign.twoColumns,
};

const COLUMN_WORDS: Readonly<Record<Columns, string>> = {
  [Columns.one]: 'One column',
  [Columns.two]: 'Side by side',
};

/** Not there for code that is the same on both sides, or that only one side has. */
const ColumnTools = ({ parts, columns, onColumns }: ColumnToolsProps): JSX.Element | null =>
  parts.some(({ file }) => canBeSideBySide(file)) ? (
    <Joined name="Code">
      {Object.values(Columns).map((value) => (
        <IconButton
          key={value}
          icon={COLUMN_ICONS[value]}
          name={COLUMN_WORDS[value]}
          isOn={columns === value}
          onPress={() => {
            onColumns(value);
          }}
        />
      ))}
    </Joined>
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
    {parts.map((part, index) => (
      <FileView
        key={fileKey(part.file)}
        part={part}
        columns={columns}
        isNamed={parts.length > 1 || part.file.filePath !== namedPath}
        shown={shown.get(part.file)}
        tools={
          index === 0 ? <ColumnTools parts={parts} columns={columns} onColumns={onColumns} /> : null
        }
        {...rest}
      />
    ))}
  </div>
);
