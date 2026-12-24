import type { SymbolId } from './symbol.js';

export const FactKind = {
  callersNotUpdated: 'callers-not-updated',
  circularDependency: 'circular-dependency',
  gap: 'gap',
  widelyUsed: 'widely-used',
  noChangedTest: 'no-changed-test',
} as const;

export type FactKind = (typeof FactKind)[keyof typeof FactKind];

/** The number of users from which a changed symbol is `widely-used`. */
export const WIDELY_USED_THRESHOLD = 3;

/**
 * Something about a changed symbol that a reviewer can check against the
 * code. Never a score or a verdict.
 */
export type Fact =
  | {
      /**
       * The symbol's signature changed and at least one direct caller did
       * not. Callers past the caller cap count too, so none of them may be
       * listed; a caller in a changed generated or config file does not.
       */
      kind: typeof FactKind.callersNotUpdated;
      symbol: SymbolId;
    }
  | {
      /**
       * The link `from` → `to` closes a circle of two or more symbols that
       * call or reference each other in the new code; links to types don't
       * count. One entry per closing link, so a changed symbol can be in a
       * circle that no entry lists: a longer one that the same link closes.
       */
      kind: typeof FactKind.circularDependency;
      from: SymbolId;
      /** Changed: the first of the circle's changed symbols that `stories` shows in full. */
      to: SymbolId;
      /**
       * The circle in order, starting and ending with `to`; the last but one
       * is `from`. Each symbol is changed or listed in
       * `Walkthrough.context.symbols`. The shortest circle the link closes,
       * then the first by where its symbols are declared.
       */
      path: SymbolId[];
    }
  | {
      /** An entry of `Walkthrough.unresolvedEdges` starts in the symbol. */
      kind: typeof FactKind.gap;
      symbol: SymbolId;
    }
  | {
      /**
       * No added or modified test file imports the symbol, or something it
       * is written inside. A test file that did not change may still import
       * it, and a test may reach it through other code. Given to no symbol
       * while `Walkthrough.unresolvedTestImports` has an entry, and never to
       * a removed symbol, a template, a stylesheet or a file's loose code.
       * Not the reverse of `Walkthrough.testChanges`: that also has deleted
       * tests, and leaves out what a test runs or loads without naming it.
       */
      kind: typeof FactKind.noChangedTest;
      symbol: SymbolId;
    }
  | {
      /** At least `WIDELY_USED_THRESHOLD` symbols use this one, as code or as a type. */
      kind: typeof FactKind.widelyUsed;
      symbol: SymbolId;
      /**
       * The distinct symbols with a use of it in `Walkthrough.edgeUses`, in
       * the new code (the old code for a removed symbol), plus its
       * `hiddenCallers` in `Walkthrough.context.frontier`.
       */
      users: number;
    };
