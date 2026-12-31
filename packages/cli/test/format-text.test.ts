import { describe, expect, it } from 'vitest';
import {
  ChangeKind,
  EdgeKind,
  MechanicalReason,
  StoryStepType,
  SymbolKind,
  UnresolvedReason,
  type DiffHunk,
  type Edge,
  type StoryStep,
  type SymbolChange,
  type SymbolId,
  type Walkthrough,
} from '@diffthread/core';
import { formatAsText } from '../src/format-text.js';

const REPO = 'github.com/acme/shop';
const BASE_SHA = 'a'.repeat(40);
const HEAD_SHA = 'b'.repeat(40);

function id(filePath: string, qualifiedName: string, repoId = REPO): SymbolId {
  return { repoId, filePath, qualifiedName };
}

function hunk(filePath: string, starts: { old: number; new: number }, lines: string[]): DiffHunk {
  const oldLines = lines.filter((line) => !line.startsWith('+')).length;
  const newLines = lines.filter((line) => !line.startsWith('-')).length;

  return {
    repoId: REPO,
    filePath,
    oldStart: starts.old,
    oldLines,
    newStart: starts.new,
    newLines,
    lines,
    oldNoNewlineAtEnd: false,
    newNoNewlineAtEnd: false,
  };
}

function modified(
  symbol: SymbolId,
  hunks: DiffHunk[],
  kind: SymbolKind = SymbolKind.function,
): SymbolChange {
  return { symbol, kind, hunks, change: ChangeKind.modified, signature: '' };
}

function full(depth: number, symbolChange: SymbolChange, via?: SymbolId[]): StoryStep {
  return {
    type: StoryStepType.full,
    depth,
    ...(via !== undefined ? { via } : {}),
    step: {
      symbolChange,
      incoming: [],
      outgoing: [],
      inputTypes: [],
      outputTypes: [],
      hasChangedTypes: false,
    },
  };
}

function walkthrough(parts: Partial<Walkthrough> = {}): Walkthrough {
  return {
    schemaVersion: '0.12.0',
    repos: [{ id: REPO }],
    stories: [],
    mechanicalChanges: [],
    testChanges: [],
    unresolvedTestImports: [],
    context: { symbols: [], edges: [], frontier: [] },
    unresolvedEdges: [],
    edgeUses: [],
    facts: [],
    symbolRanges: [],
    unclassifiedChanges: [],
    metadata: {
      baseRef: 'main',
      headRef: 'HEAD',
      baseCommit: BASE_SHA,
      headCommit: HEAD_SHA,
      project: 'tsconfig.json',
      warnings: [],
    },
    ...parts,
  };
}

const HEADER = [
  `DiffThread walkthrough of ${REPO}`,
  `Base: main (merge-base ${BASE_SHA})`,
  `Head: HEAD (${HEAD_SHA})`,
  'Tsconfig: tsconfig.json',
  '',
];

const handleOrder = modified(id('src/handle-order.ts', 'handleOrder'), [
  hunk('src/handle-order.ts', { old: 12, new: 12 }, ['-  return 1;', '+  return 2;']),
]);
const calculateTotal: SymbolChange = {
  symbol: id('src/calculate-total.ts', 'calculateTotal'),
  kind: SymbolKind.function,
  hunks: [hunk('src/calculate-total.ts', { old: 2, new: 3 }, ['+export function x(): void {}'])],
  change: ChangeKind.signatureChanged,
  signatureBefore: 'calculateTotal()',
  signatureAfter: 'calculateTotal(tax)',
};
const roundCents = modified(id('src/money.ts', 'roundCents'), [
  hunk('src/money.ts', { old: 8, new: 8 }, ['-a', '+b']),
]);
const template = modified(
  id('src/order-view.ts', 'OrderView.<template>'),
  [hunk('src/order-view.html', { old: 5, new: 5 }, ['-<p>a</p>', '+<p>b</p>'])],
  SymbolKind.template,
);
const handleRefund = modified(id('src/handle-order.ts', 'handleRefund'), [
  hunk('src/handle-order.ts', { old: 40, new: 40 }, [' x', '-y', '+Y']),
]);
const legacyRefund: SymbolChange = {
  symbol: id('src/handle-refund.ts', 'legacyRefund'),
  kind: SymbolKind.function,
  hunks: [hunk('src/handle-refund.ts', { old: 30, new: 28 }, ['-function a() {', '-}'])],
  oldFilePath: 'src/refund-old.ts',
  change: ChangeKind.removed,
  signatureBefore: 'legacyRefund()',
};

const formatPrice = id('src/format.ts', 'formatPrice');
const helper = id('src/helper.ts', 'helper');

const STORIES: Walkthrough['stories'] = [
  {
    entryPoint: handleOrder.symbol,
    steps: [
      full(0, handleOrder),
      full(1, calculateTotal),
      full(2, roundCents, [formatPrice, helper]),
      full(1, template),
    ],
  },
  {
    entryPoint: handleRefund.symbol,
    steps: [
      full(0, handleRefund),
      {
        type: StoryStepType.sharedRef,
        depth: 1,
        symbol: calculateTotal.symbol,
        renderedInStoryIndex: 0,
        via: [formatPrice],
      },
      full(1, legacyRefund),
    ],
  },
];

const CONTEXT: Walkthrough['context'] = {
  symbols: [
    {
      symbol: formatPrice,
      outgoingDistance: 1,
      line: 4,
      affectedBySignatureChange: false,
    },
  ],
  edges: [],
  frontier: [],
};

function unresolved(from: SymbolId, kind: EdgeKind, toHint: string): Edge {
  return { resolved: false, from, toHint, kind, reason: UnresolvedReason.injectionToken };
}

const FULL = walkthrough({
  stories: STORIES,
  context: CONTEXT,
  mechanicalChanges: [
    { repoId: REPO, filePath: 'package-lock.json', reason: MechanicalReason.lockfile },
    {
      repoId: REPO,
      filePath: 'src/handle-order.ts',
      reason: MechanicalReason.outsideDeclarations,
      hunks: [
        hunk('src/handle-order.ts', { old: 1, new: 1 }, [
          "-import { a } from './a';",
          "+import { a, b } from './a';",
          "+import { c } from './c';",
        ]),
      ],
    },
    {
      repoId: REPO,
      filePath: 'src/new-name.ts',
      reason: MechanicalReason.renameOrMove,
      oldFilePath: 'src/old-name.ts',
    },
    {
      repoId: REPO,
      filePath: 'src/notes.md',
      reason: MechanicalReason.notInProject,
      hunks: [
        hunk('src/notes.md', { old: 3, new: 3 }, ['-a', '-b', '-c', '+A', ' x', '+y']),
        hunk('src/notes.md', { old: 20, new: 19 }, ['-z']),
      ],
    },
    { repoId: REPO, filePath: 'logo.png', reason: MechanicalReason.notInProject, hunks: [] },
  ],
  testChanges: [
    {
      attached: true,
      repoId: REPO,
      filePath: 'src/handle-order.test.ts',
      exercisesSymbol: calculateTotal.symbol,
    },
    { attached: false, repoId: REPO, filePath: 'src/format.test.ts' },
    {
      attached: true,
      repoId: REPO,
      filePath: 'src/handle-order.test.ts',
      exercisesSymbol: handleOrder.symbol,
    },
    { attached: false, repoId: 'other', filePath: 'src/handle-order.test.ts' },
  ],
  unresolvedEdges: [
    unresolved(
      id('src/order-service.ts', 'OrderService.placeOrder'),
      EdgeKind.call,
      'this.logger.log(...)',
    ),
    unresolved(
      id('src/order-service.ts', 'OrderService.placeOrder'),
      EdgeKind.reference,
      'this.handlers[name]',
    ),
    unresolved(id('src/order-view.ts', 'OrderView'), EdgeKind.typeUsage, 'Missing'),
  ],
  metadata: {
    baseRef: 'main',
    headRef: 'feature',
    baseCommit: BASE_SHA,
    headCommit: HEAD_SHA,
    project: 'apps/web/tsconfig.app.json',
    warnings: ['package `@acme/ui` did not resolve on head'],
  },
});

const FULL_TEXT = [
  `DiffThread walkthrough of ${REPO}`,
  `Base: main (merge-base ${BASE_SHA})`,
  `Head: feature (${HEAD_SHA})`,
  'Tsconfig: apps/web/tsconfig.app.json',
  '',
  'Stories (2)',
  '',
  'Story 1: handleOrder',
  '  handleOrder (function, modified) src/handle-order.ts:12',
  '    calculateTotal (function, signature-changed) src/calculate-total.ts:3',
  '      roundCents (function, modified) src/money.ts:8, via formatPrice (src/format.ts:4), helper (src/helper.ts)',
  '    OrderView.<template> (template, modified) src/order-view.html:5',
  '',
  'Story 2: handleRefund',
  '  handleRefund (function, modified) src/handle-order.ts:41',
  '    calculateTotal: shown in story 1, via formatPrice (src/format.ts:4)',
  '    legacyRefund (function, removed) src/refund-old.ts:30 in the old code',
  '',
  'Mechanical changes (5)',
  '  package-lock.json: lockfile',
  '  src/handle-order.ts lines 1-2; old line 1: outside-declarations (the rest of this file is in story 1, 2)',
  '  src/new-name.ts: rename-or-move, from src/old-name.ts',
  '  src/notes.md lines 3, 5; old lines 3-5, 20: not-in-project',
  '  logo.png: not-in-project',
  '',
  'Test changes (3)',
  '  src/handle-order.test.ts tests calculateTotal (src/calculate-total.ts), handleOrder (src/handle-order.ts)',
  '  src/format.test.ts tests no changed code',
  '  src/handle-order.test.ts tests no changed code',
  '',
  'Unresolved references (3)',
  '  OrderService.placeOrder (src/order-service.ts) calls this.logger.log(...): injection-token',
  '  OrderService.placeOrder (src/order-service.ts) references this.handlers[name]: injection-token',
  '  OrderView (src/order-view.ts) references type Missing: injection-token',
  '',
  'Warnings (1)',
  '  package `@acme/ui` did not resolve on head',
  '',
].join('\n');

function hasNoControlCharacterButLineFeed(text: string): boolean {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);

    if (code < 0x20 && code !== 0x0a) {
      return false;
    }
  }

  return true;
}

describe('formatAsText', () => {
  it('prints the header, stories with depth, locations, via and shared refs, and every section', () => {
    expect(formatAsText(FULL)).toBe(FULL_TEXT);
  });

  it('prints each empty section as one "none" line and leaves out unclassified changes', () => {
    expect(formatAsText(walkthrough())).toBe(
      [
        ...HEADER,
        'Stories: none',
        '',
        'Mechanical changes: none',
        '',
        'Test changes: none',
        '',
        'Unresolved references: none',
        '',
        'Warnings: none',
        '',
      ].join('\n'),
    );
  });

  it('prints unclassified changes last, as a pipeline bug, like full steps', () => {
    expect(formatAsText(walkthrough({ unclassifiedChanges: [roundCents] }))).toBe(
      [
        ...HEADER,
        'Stories: none',
        '',
        'Mechanical changes: none',
        '',
        'Test changes: none',
        '',
        'Unresolved references: none',
        '',
        'Warnings: none',
        '',
        'Unclassified changes (1): a pipeline bug, please report it',
        '  roundCents (function, modified) src/money.ts:8',
        '',
      ].join('\n'),
    );
  });

  it('points a change whose first hunk only removes lines at the old line', () => {
    const trimmed = modified(id('src/money.ts', 'trim'), [
      hunk('src/money.ts', { old: 6, new: 5 }, [' a', '-b']),
    ]);

    expect(
      formatAsText(
        walkthrough({ stories: [{ entryPoint: trimmed.symbol, steps: [full(0, trimmed)] }] }),
      ),
    ).toContain('\n  trim (function, modified) src/money.ts:7 in the old code\n');
  });

  it('prints only the file of a change with no hunks rather than failing', () => {
    const empty = modified(id('src/money.ts', 'odd'), []);

    expect(
      formatAsText(
        walkthrough({ stories: [{ entryPoint: empty.symbol, steps: [full(0, empty)] }] }),
      ),
    ).toContain('\n  odd (function, modified) src/money.ts\n');
  });

  it('writes only printable characters and line feeds: no carriage return or escape code', () => {
    for (const text of [formatAsText(FULL), formatAsText(walkthrough())]) {
      expect(text).not.toContain('\r');
      expect(text).not.toContain('\u001b');
      expect(hasNoControlCharacterButLineFeed(text)).toBe(true);
      expect(text.endsWith('\n') && !text.endsWith('\n\n')).toBe(true);
    }
  });
});

describe('formatAsText for changes with no changed line of their own', () => {
  const checkPhone: SymbolChange = {
    symbol: id('src/checks.ts', 'checkPhone'),
    kind: SymbolKind.function,
    hunks: [],
    line: 11,
    change: ChangeKind.added,
    signatureAfter: 'checkPhone()',
  };
  const checkEmail: SymbolChange = {
    symbol: id('src/checks.ts', 'checkEmail'),
    kind: SymbolKind.function,
    hunks: [],
    line: 5,
    change: ChangeKind.removed,
    signatureBefore: 'checkEmail()',
  };

  function stepLines(steps: StoryStep[]): string[] {
    return formatAsText(
      walkthrough({ stories: [{ entryPoint: checkPhone.symbol, steps }], context: CONTEXT }),
    )
      .split('\n')
      .filter((line) => line.startsWith('  '));
  }

  it('prints where the symbol is declared, on the side it exists, and says no line of it changed', () => {
    expect(stepLines([full(0, checkPhone), full(0, checkEmail)])).toEqual([
      '  checkPhone (function, added) src/checks.ts:11, no changed line of its own',
      '  checkEmail (function, removed) src/checks.ts:5 in the old code, no changed line of its own',
    ]);
  });

  it('names the old path of a removed symbol only, when the file was renamed', () => {
    expect(
      stepLines([
        full(0, { ...checkEmail, oldFilePath: 'src/old-checks.ts' }),
        full(0, { ...checkPhone, oldFilePath: 'src/old-checks.ts' }),
      ]),
    ).toEqual([
      '  checkEmail (function, removed) src/old-checks.ts:5 in the old code, no changed line of its own',
      '  checkPhone (function, added) src/checks.ts:11, no changed line of its own',
    ]);
  });

  it('keeps the unchanged code a step is reached through last', () => {
    expect(stepLines([full(1, checkPhone, [formatPrice])])).toEqual([
      '    checkPhone (function, added) src/checks.ts:11, no changed line of its own, via formatPrice (src/format.ts:4)',
    ]);
  });

  it('points a mechanical entry at the story of a step with no hunks in the same file', () => {
    const text = formatAsText(
      walkthrough({
        stories: [{ entryPoint: checkPhone.symbol, steps: [full(0, checkPhone)] }],
        mechanicalChanges: [
          {
            repoId: REPO,
            filePath: 'src/checks.ts',
            reason: MechanicalReason.outsideDeclarations,
            hunks: [hunk('src/checks.ts', { old: 10, new: 10 }, ['-/*'])],
          },
          {
            repoId: REPO,
            filePath: 'src/other.ts',
            reason: MechanicalReason.outsideDeclarations,
            hunks: [hunk('src/other.ts', { old: 1, new: 1 }, ['-/*'])],
          },
        ],
      }),
    );

    expect(text).toContain(
      '  src/checks.ts old line 10: outside-declarations (the rest of this file is in story 1)\n',
    );
    expect(text).toContain('  src/other.ts old line 1: outside-declarations\n');
  });
});

describe('formatAsText with control characters from the reviewed code', () => {
  it('escapes control characters in paths, names and warnings so none reaches the terminal', () => {
    const multiLine = modified(id('src/keys.ts', 'Keys.[\n  key\n]'), [
      hunk('src/keys.ts', { old: 3, new: 3 }, ['-a', '+b']),
    ]);
    const text = formatAsText(
      walkthrough({
        stories: [{ entryPoint: multiLine.symbol, steps: [full(0, multiLine)] }],
        mechanicalChanges: [
          {
            repoId: REPO,
            filePath: 'docs/a\u001b]0;x\u0007b\u0085.md',
            reason: MechanicalReason.notInProject,
            hunks: [],
          },
        ],
        metadata: {
          baseRef: 'main',
          headRef: 'HEAD',
          baseCommit: BASE_SHA,
          headCommit: HEAD_SHA,
          project: 'tsconfig.json',
          warnings: ['tab\there, return\rthere, delete\u007f'],
        },
      }),
    );

    expect(text).toContain('\n  Keys.[\\n  key\\n] (function, modified) src/keys.ts:3\n');
    expect(text).toContain('\n  docs/a\\x1b]0;x\\x07b\\x85.md: not-in-project\n');
    expect(text).toContain('\n  tab\\there, return\\rthere, delete\\x7f\n');
    expect(hasNoControlCharacterButLineFeed(text)).toBe(true);
    expect(text).not.toMatch(/[\u007f-\u009f]/u);
  });
});

describe('formatAsText step locations with changed blank lines', () => {
  const stepLine = (change: SymbolChange): string | undefined =>
    formatAsText(
      walkthrough({ stories: [{ entryPoint: change.symbol, steps: [full(0, change)] }] }),
    )
      .split('\n')
      .find((line) => line.startsWith(`  ${change.symbol.qualifiedName} (`));

  it('locates an added change at its first line of code when its hunk starts with a blank line', () => {
    const middle: SymbolChange = {
      symbol: id('src/a.ts', 'middle'),
      kind: SymbolKind.function,
      hunks: [
        hunk('src/a.ts', { old: 3, new: 4 }, [' }', '+', '+export function middle() {', '+}']),
      ],
      change: ChangeKind.added,
      signatureAfter: 'middle()',
    };

    expect(stepLine(middle)).toBe('  middle (function, added) src/a.ts:6');
  });

  it('locates a removed change at its first line of code in the old file', () => {
    const dropOne: SymbolChange = {
      symbol: id('src/new.ts', 'C.dropOne'),
      kind: SymbolKind.method,
      hunks: [hunk('src/new.ts', { old: 4, new: 4 }, [' }', '-', '-  dropOne() {', '-  }'])],
      oldFilePath: 'src/old.ts',
      change: ChangeKind.removed,
      signatureBefore: 'dropOne()',
    };

    expect(stepLine(dropOne)).toBe('  C.dropOne (method, removed) src/old.ts:6 in the old code');
  });

  it('skips a first hunk of blank lines for the next hunk with code, in its own file', () => {
    const change = modified(
      id('src/a.ts', 'A.<template>'),
      [
        hunk('src/a.ts', { old: 3, new: 3 }, [' x', '+']),
        hunk('src/b.html', { old: 10, new: 11 }, ['-<p>a</p>', '+<p>b</p>']),
      ],
      SymbolKind.template,
    );

    expect(stepLine(change)).toBe('  A.<template> (template, modified) src/b.html:11');
  });

  it('points code replaced by a blank line at the old code', () => {
    const change = modified(id('src/a.ts', 'f'), [
      hunk('src/a.ts', { old: 10, new: 20 }, [' a', '-  return 1;', '+']),
    ]);

    expect(stepLine(change)).toBe('  f (function, modified) src/a.ts:11 in the old code');
  });

  it('keeps the first changed line of a change with only blank lines', () => {
    const change = modified(id('src/a.ts', 'f'), [
      hunk('src/a.ts', { old: 5, new: 5 }, [' a', '+']),
    ]);

    expect(stepLine(change)).toBe('  f (function, modified) src/a.ts:6');
  });
});
