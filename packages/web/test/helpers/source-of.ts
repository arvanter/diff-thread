import ts from 'typescript';

export function sourceOf(file: string, text: string): ts.SourceFile {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;

  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
}
