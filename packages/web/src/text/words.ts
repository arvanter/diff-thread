import {
  ChangeKind,
  EdgeKind,
  FactKind,
  MechanicalReason,
  SymbolKind,
  UnresolvedReason,
  WIDELY_USED_THRESHOLD,
} from '@diffthread/core/types';
import type { SetAsideCode } from '../model/code-refs.js';
import { LinkWay } from '../model/link-way.js';
import { SetAsideKind } from '../model/set-aside.js';

/** What a pick has to do with the code at the other end, before a number. */
export const REFERENCE_WORDS = {
  [LinkWay.in]: 'referenced by',
  [LinkWay.out]: 'references',
} as const;

interface Explained {
  title: string;
  meaning: string;
}

export const FACT_WORDS: Readonly<Record<FactKind, Explained>> = {
  [FactKind.callersNotUpdated]: {
    title: 'Callers not updated',
    meaning:
      'The way this code is declared changed, such as its parameters or types, but some code that references it directly did not. That can be fine: check that the unchanged code still fits.',
  },
  [FactKind.circularDependency]: {
    title: 'Circular dependency',
    meaning:
      'This code ends up at itself again, through the other code it references. A circle is marked once, at the piece where it closes.',
  },
  [FactKind.gap]: {
    title: 'Gap',
    meaning:
      'This code references something, but the code alone doesn’t say what. One piece of code can have more than one: the Gaps section lists them all.',
  },
  [FactKind.noChangedTest]: {
    title: 'No changed test',
    meaning:
      'No test file that this change adds or modifies imports this code. Older tests may still cover it, and so may a test that gets to it through other code. Importing a class counts for all its methods. Code that isn’t exported mostly has this mark too, as a test can’t import it directly.',
  },
  [FactKind.widelyUsed]: {
    title: 'Widely used',
    meaning: `At least ${String(WIDELY_USED_THRESHOLD)} pieces of code reference this, so a mistake here reaches further.`,
  },
};

/** For a card in an opened box. “Widely used” has none. */
export const SHORT_FACT_WORDS: Readonly<
  Record<Exclude<FactKind, typeof FactKind.widelyUsed>, string>
> = {
  [FactKind.callersNotUpdated]: 'callers not updated',
  [FactKind.circularDependency]: 'circular',
  [FactKind.gap]: 'gap',
  [FactKind.noChangedTest]: 'no changed test',
};

/** What a kind of fact is never given to, where that isn't clear from its meaning. */
export const FACT_LIMITS: Readonly<Partial<Record<FactKind, string>>> = {
  [FactKind.noChangedTest]:
    'Deleted tests don’t count. Removed code, templates, styles and the loose code of a file never have this mark.',
};

export const GAP_WORDS: Readonly<Record<UnresolvedReason, Explained>> = {
  [UnresolvedReason.interfaceMember]: {
    title: 'Through an interface',
    meaning: 'The interface says what there is, not which code is behind it.',
  },
  [UnresolvedReason.abstractMember]: {
    title: 'Through an abstract class',
    meaning:
      'The abstract class leaves this to its subclasses, and the code doesn’t say which one it is here.',
  },
  [UnresolvedReason.injectionToken]: {
    title: 'Injected by a token',
    meaning: 'What the token stands for is chosen where the app is set up, not where it is used.',
  },
  [UnresolvedReason.callbackParameter]: {
    title: 'Passed in as a parameter',
    meaning: 'Whoever calls this code decides what runs here.',
  },
  [UnresolvedReason.callbackProperty]: {
    title: 'Set from outside',
    meaning:
      'The function is a property without a value of its own, so other code decides what runs here.',
  },
  [UnresolvedReason.localVariable]: {
    title: 'Kept in a variable',
    meaning: 'What the variable holds depends on the code that ran before.',
  },
  [UnresolvedReason.dynamicPropertyAccess]: {
    title: 'Looked up by a name made while running',
    meaning: 'The name between the brackets is only known when the code runs.',
  },
  [UnresolvedReason.anyTyped]: {
    title: 'No type to go by',
    meaning: 'The value has the type any, so TypeScript knows nothing about it.',
  },
  [UnresolvedReason.noSymbol]: {
    title: 'Not found',
    meaning: 'TypeScript finds no declaration for this name.',
  },
  [UnresolvedReason.unresolvedImport]: {
    title: 'The import leads nowhere',
    meaning: 'The file or package this name is imported from was not found.',
  },
  [UnresolvedReason.dependencyImportUnresolved]: {
    title: 'The package’s own import leads nowhere',
    meaning: 'The package was found, but not the file it takes this name from.',
  },
  [UnresolvedReason.templateMember]: {
    title: 'Not in the component',
    meaning: 'The template uses a name that its component doesn’t have.',
  },
};

export const SET_ASIDE_WORDS: Readonly<Record<SetAsideKind, Explained>> = {
  [SetAsideKind.unnamed]: {
    title: 'Changed lines no story shows',
    meaning:
      'The analysis found no place for these lines, so check them by hand. They can be in the template or styles of a component whose own file is a test, generated or settings file, or was only moved.',
  },
  [SetAsideKind.tests]: {
    title: 'Tests',
    meaning:
      'Changed test files, deleted ones too, each with the changed code it imports by name. A test can also run or load a file without naming anything in it, which isn’t listed here.',
  },
  [SetAsideKind.outsideDeclarations]: {
    title: 'Imports and other lines around the code',
    meaning:
      'Changed lines that belong to no piece of code, such as imports, and code files without a changed line.',
  },
  [SetAsideKind.formattingOnly]: {
    title: 'Formatting only',
    meaning: 'Only spaces and line breaks changed. The code says the same as before.',
  },
  [SetAsideKind.renameOrMove]: {
    title: 'Renamed or moved',
    meaning: 'The file has a new name or place, and the same content.',
  },
  [SetAsideKind.config]: {
    title: 'Configuration',
    meaning: 'Settings of the project and its tools, such as package.json and tsconfig.json.',
  },
  [SetAsideKind.lockfile]: {
    title: 'Lockfiles',
    meaning: 'The exact package versions, written by the package manager.',
  },
  [SetAsideKind.generated]: {
    title: 'Generated files',
    meaning: 'Their name or folder says that a tool wrote them, not a person.',
  },
  [SetAsideKind.notInProject]: {
    title: 'Not in this project',
    meaning:
      'Files that the analysed tsconfig doesn’t cover, such as documents, images and the code of other packages.',
  },
};

export const SET_ASIDE_CODE_WORDS: Readonly<Record<SetAsideCode, string>> = {
  [MechanicalReason.generated]: 'in a changed generated file',
  [MechanicalReason.config]: 'in a changed settings file',
};

export const EDGE_WORDS: Readonly<Record<EdgeKind, string>> = {
  [EdgeKind.call]: 'A call',
  [EdgeKind.reference]: 'A reference',
  [EdgeKind.typeUsage]: 'A type',
};

export const CHANGE_WORDS: Readonly<Record<ChangeKind, string>> = {
  [ChangeKind.added]: 'added',
  [ChangeKind.modified]: 'changed',
  [ChangeKind.signatureChanged]: 'signature changed',
  [ChangeKind.removed]: 'removed',
};

export const SYMBOL_WORDS: Readonly<Record<SymbolKind, string>> = {
  [SymbolKind.function]: 'function',
  [SymbolKind.method]: 'method',
  [SymbolKind.class]: 'class',
  [SymbolKind.interface]: 'interface',
  [SymbolKind.typeAlias]: 'type',
  [SymbolKind.enum]: 'enum',
  [SymbolKind.variable]: 'variable',
  [SymbolKind.property]: 'property',
  [SymbolKind.module]: 'top-level code',
  [SymbolKind.template]: 'template',
  [SymbolKind.styles]: 'styles',
};

export const HOW_LONG_MARKS_LAST = 'Marks last until this page is closed or loaded again.';
