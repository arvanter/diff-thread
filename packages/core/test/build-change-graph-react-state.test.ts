import { ts } from 'ts-morph';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildChangeGraph, mapHunksToSymbols } from '../src/pipeline/index.js';
import type { Edge } from '../src/types/index.js';
import { inMemoryChange, type Files, type InMemoryChange } from './helpers/in-memory-change.js';
import { graphFixture } from './helpers/map-fixture.js';

const FIXTURE_TIMEOUT = 60_000;

function gapsOf(edges: readonly Edge[], isFrom: (from: Edge['from']) => boolean): string[] {
  return edges.flatMap((edge) =>
    edge.resolved || !isFrom(edge.from) ? [] : [`${edge.toHint} (${edge.reason})`],
  );
}

function gapsIn(edges: readonly Edge[], qualifiedName: string): string[] {
  return gapsOf(edges, (from) => from.qualifiedName === qualifiedName);
}

describe('buildChangeGraph: the setter of React’s useState', () => {
  let edges: Edge[] = [];

  beforeAll(async () => {
    edges = (await graphFixture('react-state', { repo: { installed: 'installed' } })).graph.edges;
  }, FIXTURE_TIMEOUT);

  it('is no gap when a changed component calls it', () => {
    expect(gapsIn(edges, 'Toggle')).toEqual([]);
  });

  it.each([
    ['with useState under another name', 'OtherName'],
    ['with React.useState from a default import', 'FromDefault'],
    ['with React.useState from a namespace import', 'FromNamespace'],
    ['with only the setter taken out', 'SetterOnly'],
    ['in an effect and in a function of the component', 'InEffect'],
    ['under a name that does not start with set', 'OddName'],
    ['with a function of the repo', 'Counter'],
    ['in a hook of the repo', 'useStored'],
  ])('is no gap when called %s', (_how, name) => {
    expect(gapsIn(edges, name)).toEqual([]);
  });

  it.each([
    ['a function that the state holds', 'HeldByState', 'run(...) (local-variable)'],
    ['a setter from a hook of the repo', 'FromOwnHook', 'setName(...) (local-variable)'],
    ['the dispatch of useReducer', 'FromReducer', 'dispatch(...) (local-variable)'],
    ['what useCallback gives back', 'FromCallback', 'save(...) (local-variable)'],
    ['a function taken out of a ref', 'FromRef', 'run(...) (local-variable)'],
    ['a function taken out of a map', 'FromMap', 'run(...) (local-variable)'],
    ['a setter in a let', 'Reassigned', 'setCount(...) (local-variable)'],
    ['a setter from another package', 'FromOtherPackage', 'setCount(...) (local-variable)'],
    ['a setter from a useState of the repo', 'FromOwnState', 'setCount(...) (local-variable)'],
    ['a prop, beside a setter of React', 'Both', 'onDone(...) (callback-parameter)'],
  ])('leaves the gap of %s', (_what, name, gap) => {
    expect(gapsIn(edges, name)).toEqual([gap]);
  });

  it('leaves the link to a function that is passed to it', () => {
    const inFixture = { repoId: 'fixture', filePath: 'src/followed.tsx' };

    expect(edges).toContainEqual({
      resolved: true,
      from: { ...inFixture, qualifiedName: 'Counter' },
      to: { ...inFixture, qualifiedName: 'addOne' },
      kind: 'reference',
    });
  });

  it('is a gap when React is not installed', async () => {
    const code = lines(
      "import { useState } from 'react';",
      '',
      'export function Toggle() {',
      '  const [open, setOpen] = useState(false);',
      '',
      '  return () => setOpen(!open);',
      '}',
    );
    const withoutReact = await edgesOf(addedTo({}, { 'src/toggle.ts': code }));

    expect(gapsIn(withoutReact, 'Toggle')).toEqual([
      'setOpen(...) (any-typed)',
      'useState(...) (unresolved-import)',
    ]);
  });
});

const lines = (...text: string[]): string => [...text, ''].join('\n');

const REACT_TYPES = lines(
  'export = React;',
  'export as namespace React;',
  '',
  'declare namespace React {',
  '  type SetStateAction<S> = S | ((previous: S) => S);',
  '  type Dispatch<A> = (value: A) => void;',
  '  interface CSSProperties { color?: string }',
  '',
  '  function useState<S>(initial: S | (() => S)): [S, Dispatch<SetStateAction<S>>];',
  '  function useState<S = undefined>(): [S | undefined, Dispatch<SetStateAction<S | undefined>>];',
  '  function useTransition(): [boolean, (run: () => void) => void];',
  '}',
);

const STATE_TYPES = 'export function useState<S>(initial: S): [S, (next: S) => void];\n';

const PACKAGES: Files = {
  'node_modules/@types/react/index.d.ts': REACT_TYPES,
  'node_modules/@types/react-dom/index.d.ts': STATE_TYPES,
  'node_modules/@acme/react/index.d.ts': STATE_TYPES,
  'node_modules/preact/index.d.ts': STATE_TYPES,
  'node_modules/react-state/index.d.ts': STATE_TYPES,
  'node_modules/passes-on/index.d.ts': "export { useState } from 'react';\n",
};

const OWN_CODE: Files = {
  'src/own.ts': lines(
    "import React, { useState } from 'react';",
    '',
    'export const traced: typeof React = { ...React };',
    'export const useTyped: typeof useState = ((first: unknown) => [first, () => 1]) as never;',
    'export const again = useState;',
    'export const wrap = <T>(pair: T): T => pair;',
    '',
    'export function useOwn(): [number, React.Dispatch<React.SetStateAction<number>>] {',
    '  return [0, () => undefined];',
    '}',
    '',
    'export const Merged: typeof React = { ...React };',
    'export namespace Merged { export type Mark = string }',
    '',
    'declare const ReactLike: typeof React & (new () => object);',
    'export class Based extends ReactLike {}',
    'export namespace Based { export const extra = 1 }',
    '',
    'export namespace Holding { export const useState = traced.useState }',
    'export namespace Passing { export import useState = React.useState }',
    '',
    'export default traced;',
  ),
  'src/added-to-react.ts': lines(
    "import 'react';",
    '',
    "declare module 'react' {",
    "  interface CSSProperties { '--gap'?: string }",
    "  export const ReactKit: typeof import('react');",
    '}',
  ),
  'src/copy.ts': lines(
    "import React = require('react');",
    '',
    'const own: typeof React = { ...React };',
    '',
    'export = own;',
  ),
  'src/copy-in-js.js': lines(
    "const React = require('react');",
    '',
    'module.exports = Object.assign({}, React);',
  ),
  'src/hook-of-copy.ts': lines(
    "import React from 'react';",
    '',
    'const own: typeof React = { ...React };',
    '',
    'export default own.useState;',
  ),
  'src/hook-of-untyped-copy.ts': lines(
    "import React from 'react';",
    '',
    'const own = { ...React };',
    '',
    'export default own.useState;',
  ),
  'src/hook-of-copy-equals.ts': lines(
    "import React = require('react');",
    '',
    'const own: typeof React = { ...React };',
    '',
    'export = own.useState;',
  ),
  'src/hook-of-copy-in-js.js': lines(
    "const React = require('react');",
    '',
    'const own = { ...React };',
    '',
    'exports.useState = own.useState;',
  ),
  'src/copy-passed-on.ts': "export { useState } from './copy';\n",
  'src/barrel.ts': "export { useState, useState as useKept } from 'react';\n",
};

const COMPILER_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.CommonJS,
  moduleResolution: ts.ModuleResolutionKind.Node10,
  esModuleInterop: true,
  allowJs: true,
  types: [],
};

const REACT = "import React, { useState } from 'react';";
const OWN =
  "import own, { Based, Holding, Merged, Passing, again, traced, useOwn, useTyped, wrap } from './own';";

type Case = readonly [what: string, code: string];

function runs(imports: string, ...body: string[]): string {
  return lines(imports, '', 'export function run() {', ...body.map((line) => `  ${line}`), '}');
}

function setterOf(value: string, imports = lines(REACT, OWN)): string {
  return runs(imports, `const [, set] = ${value};`, 'set(1);');
}

const STAY_GAPS: readonly Case[] = [
  ['a copy of React in an object', setterOf('traced.useState(0)')],
  ['a copy of React as the default export', setterOf('own.useState(0)')],
  ['a copy of React named like a namespace', setterOf('Merged.useState(0)')],
  ['a class named like a namespace', setterOf('Based.useState(0)')],
  ['a namespace that holds a useState', setterOf('Holding.useState(0)')],
  ['a namespace that passes useState on', setterOf('Passing.useState(0)')],
  ['a function with the type of useState', setterOf('useTyped(0)')],
  ['a function that gives back the type of a setter', setterOf('useOwn()')],
  ['a function around the call', setterOf('wrap(useState(0))')],
  ['a name of the repo for useState', setterOf('again(0)')],
  ['a choice between two calls', setterOf('own ? useState(0) : useState(1)')],
  ['useTransition', setterOf('React.useTransition()')],
  ['React as a global', setterOf('React.useState(0)', '')],
  [
    'a name that the repo adds to React',
    setterOf('ReactKit.useState(0)', "import { ReactKit } from 'react';"),
  ],
  ['a copy by default', setterOf('copy.useState(0)', "import copy from './copy';")],
  ['a copy as a whole', setterOf('copy.useState(0)', "import * as copy from './copy';")],
  ['a copy by name', setterOf('useState(0)', "import { useState } from './copy';")],
  ['a copy in JS by default', setterOf('copy.useState(0)', "import copy from './copy-in-js';")],
  [
    'a copy in JS as a whole',
    setterOf('copy.useState(0)', "import * as copy from './copy-in-js';"),
  ],
  ['a copy in JS by name', setterOf('useState(0)', "import { useState } from './copy-in-js';")],
  ['a copy passed on', setterOf('useState(0)', "import { useState } from './copy-passed-on';")],
  ['the hook of a copy', setterOf('hook(0)', "import hook from './hook-of-copy';")],
  [
    'the hook of a copy without a type',
    setterOf('hook(0)', "import hook from './hook-of-untyped-copy';"),
  ],
  [
    'the hook of a copy with export =',
    setterOf('hook(0)', "import hook from './hook-of-copy-equals';"),
  ],
  [
    'the hook of a copy in JS by name',
    setterOf('useState(0)', "import { useState } from './hook-of-copy-in-js';"),
  ],
  [
    'the hook of a copy in JS as a member',
    setterOf('copy.useState(0)', "import * as copy from './hook-of-copy-in-js';"),
  ],
  [
    'a file that passes useState on',
    setterOf('useState(0)', "import { useState } from './barrel';"),
  ],
  [
    'a file that passes useState on under another name',
    setterOf('useKept(0)', "import { useKept } from './barrel';"),
  ],
  [
    'a file that passes useState on, as a whole',
    setterOf('all.useState(0)', "import * as all from './barrel';"),
  ],
  [
    'a package that passes useState on',
    setterOf('useState(0)', "import { useState } from 'passes-on';"),
  ],
  ['preact', setterOf('useState(0)', "import { useState } from 'preact';")],
  ['react-state', setterOf('useState(0)', "import { useState } from 'react-state';")],
  ['react-dom', setterOf('useState(0)', "import { useState } from 'react-dom';")],
  ['@acme/react', setterOf('useState(0)', "import { useState } from '@acme/react';")],
  [
    'a parameter with the type of React',
    lines(
      REACT,
      '',
      'export function run(own: typeof React) {',
      '  const [, set] = own.useState(0);',
      '  set(1);',
      '}',
    ),
  ],
  [
    'a variable that holds React',
    runs(REACT, 'const own = React;', 'const [, set] = own.useState(0);', 'set(1);'),
  ],
  [
    'a useState taken out of React',
    runs(REACT, 'const { useState } = React;', 'const [, set] = useState(0);', 'set(1);'),
  ],
  [
    'a useState that hides the import',
    runs(
      lines(REACT, OWN),
      'const useState = useTyped;',
      'const [, set] = useState(0);',
      'set(1);',
    ),
  ],
  ['a setter with a default', runs(REACT, 'const [, set = String] = useState(0);', 'set(1);')],
  ['the rest of the pair', runs(REACT, 'const [, ...set] = useState(0);', 'set(1);')],
  ['a pattern in a pattern', runs(REACT, 'const [[, set]] = [useState(0)];', 'set(1);')],
  [
    'a third place',
    runs(
      REACT,
      'const [, , set] = useState(0) as never as [0, 0, (value: number) => void];',
      'set(1);',
    ),
  ],
  ['an object pattern', runs(REACT, 'const { 1: set } = useState(0);', 'set(1);')],
  ['a loop over pairs', runs(REACT, 'for (const [, set] of [useState(0)]) set(1);')],
  [
    'a variable that is set later',
    runs(REACT, 'let set: (value: number) => void;', '[, set] = useState(0);', 'set(1);'),
  ],
  ['a var', runs(REACT, 'var [, set] = useState(0);', 'set(1);')],
  [
    'a pair that is taken apart later',
    runs(REACT, 'const pair = useState(0);', 'const [, set] = pair;', 'set(1);'),
  ],
  ['a setter picked by its place', runs(REACT, 'const set = useState(0)[1];', 'set(1);')],
  [
    'React imported as { default as React }',
    setterOf('React.useState(0)', "import { default as React } from 'react';"),
  ],
  ['a useState behind a comma', setterOf('(0, React.useState)(0)')],
  [
    'a useState of the file beside an import of the type',
    setterOf(
      'useState(0)',
      lines("import type { useState } from 'react';", OWN, 'const useState = traced.useState;'),
    ),
  ],
  [
    'a React of the file beside an import of the type',
    setterOf(
      'React.useState(0)',
      lines("import type React from 'react';", OWN, 'const React = traced;'),
    ),
  ],
];

const ARE_REACT: readonly Case[] = [
  ['a cast around useState', setterOf('useState(0) as [number, (value: number) => void]')],
  ['parentheses and ! around useState', setterOf('((useState)(0))!')],
  ['parentheses around React', setterOf('(React).useState(0)')],
  ['a type argument', setterOf('useState<number | null>(null)')],
  ['no first value', setterOf('useState<number>()')],
  ['a key in place of a name', setterOf("React['useState'](0)")],
  ['import = require', setterOf('React.useState(0)', "import React = require('react');")],
  ['a call with ?.', runs(REACT, 'const [, set] = useState(0);', 'set?.(1);')],
  ['a call with !', runs(REACT, 'const [, set] = useState(0);', 'set!(1);')],
  [
    'a call in a callback',
    runs(REACT, 'const [, set] = useState(0);', '[1].forEach((value) => set(value));'),
  ],
];

const PNPM_REACT = 'node_modules/.pnpm/react@19.0.0/node_modules/react/index.d.ts';
const PNPM_TYPES = 'node_modules/.pnpm/@types+react@19.0.0/node_modules/@types/react/index.d.ts';
const OTHER_CASE_REACT = 'node_modules/React/index.d.ts';
const INSIDE_REACT = 'node_modules/react/node_modules/inner-state/index.d.ts';

interface Installation {
  what: string;
  react: Files;
  reactIsAt?: string;
  options?: ts.CompilerOptions;
}

const TYPES_WITH_EXPORTS: Files = {
  'node_modules/@types/react/package.json': JSON.stringify({
    name: '@types/react',
    version: '19.0.0',
    exports: { '.': { types: './index.d.ts' } },
  }),
  'node_modules/@types/react/index.d.ts': REACT_TYPES,
};

const REACT_INSTALLED: readonly Installation[] = [
  {
    what: 'a react with types of its own',
    react: { 'node_modules/react/index.d.ts': `${STATE_TYPES}export interface CSSProperties {}\n` },
  },
  { what: 'the folders of pnpm', react: { [PNPM_REACT]: STATE_TYPES }, reactIsAt: PNPM_REACT },
  {
    what: 'the folders of pnpm for its types',
    react: { [PNPM_TYPES]: REACT_TYPES },
    reactIsAt: PNPM_TYPES,
  },
  {
    what: 'the exports of its types, for a bundler',
    react: TYPES_WITH_EXPORTS,
    options: {
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
    },
  },
  {
    what: 'the exports of its types, in an ES module of Node',
    react: { ...TYPES_WITH_EXPORTS, 'package.json': JSON.stringify({ type: 'module' }) },
    options: {
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
    },
  },
  {
    what: 'a folder in another letter case',
    react: { [OTHER_CASE_REACT]: STATE_TYPES },
    reactIsAt: OTHER_CASE_REACT,
  },
];

const NOT_REACT_INSTALLED: readonly Installation[] = [
  {
    what: 'an overload that the repo adds to useState',
    react: {
      'node_modules/@types/react/index.d.ts': REACT_TYPES,
      'src/overload.ts': lines(
        "import 'react';",
        '',
        "declare module 'react' {",
        "  function useState(mine: 'own'): ['own', (next: 'own') => void];",
        '}',
      ),
    },
  },
  {
    what: 'types of React that the repo writes itself',
    react: { 'src/react.d.ts': lines("declare module 'react' {", `  ${STATE_TYPES}`, '}') },
  },
  {
    what: 'react pointed at a file of the repo',
    react: {
      'node_modules/@types/react/index.d.ts': REACT_TYPES,
      'src/shim.ts': lines(
        "import React = require('../node_modules/@types/react/index');",
        '',
        'const own: typeof React = { ...React };',
        '',
        'export = own;',
      ),
    },
    reactIsAt: 'src/shim.ts',
  },
  {
    what: 'a package installed inside react',
    react: { [INSIDE_REACT]: STATE_TYPES },
    reactIsAt: INSIDE_REACT,
  },
];

async function edgesOf(change: InMemoryChange): Promise<Edge[]> {
  const { projects, files } = inMemoryChange({
    ...change,
    compilerOptions: { ...COMPILER_OPTIONS, ...change.compilerOptions },
    outsideProject: Object.keys(change.head).filter((path) => path.startsWith('node_modules/')),
  });
  const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });

  return (await buildChangeGraph({ projects, files, changes, linkedResources })).edges;
}

function addedTo(base: Files, added: Files): InMemoryChange {
  return { base, head: { ...base, ...added } };
}

function gapsInstalledAs({ react, reactIsAt, options }: Installation): Promise<string[]> {
  const paths = reactIsAt === undefined ? {} : { baseUrl: '/head', paths: { react: [reactIsAt] } };
  const compilerOptions = { ...options, ...paths };
  const code = lines(
    "import { useState } from 'react';",
    "import * as React from 'react';",
    '',
    'export function run() {',
    '  const [, setNamed] = useState(0);',
    '  const [, setDotted] = React.useState(0);',
    '  setNamed(1);',
    '  setDotted(1);',
    '}',
  );

  return edgesOf({ ...addedTo(react, { 'src/run.ts': code }), compilerOptions }).then((edges) =>
    gapsIn(edges, 'run'),
  );
}

describe('buildChangeGraph: what is taken for the setter of React’s useState', () => {
  const pathOf = (what: string): string => `src/${what.replace(/\W/gu, '-')}.ts`;
  let edges: Edge[] = [];

  beforeAll(async () => {
    const cases = [...STAY_GAPS, ...ARE_REACT].map(([what, code]) => [pathOf(what), code]);

    edges = await edgesOf(
      addedTo({ ...PACKAGES, ...OWN_CODE }, Object.fromEntries(cases) as Files),
    );
  }, FIXTURE_TIMEOUT);

  it.each(STAY_GAPS)('leaves the gap of %s', (what) => {
    expect(gapsOf(edges, ({ filePath }) => filePath === pathOf(what))).toContain(
      'set(...) (local-variable)',
    );
  });

  it.each(ARE_REACT)('is no gap with %s', (what) => {
    expect(gapsOf(edges, ({ filePath }) => filePath === pathOf(what))).toEqual([]);
  });

  it.each(REACT_INSTALLED)('knows React by $what', async (installation) => {
    expect(await gapsInstalledAs(installation)).toEqual([]);
  });

  it.each(NOT_REACT_INSTALLED)('does not take $what for React', async (installation) => {
    expect(await gapsInstalledAs(installation)).toEqual([
      'setDotted(...) (local-variable)',
      'setNamed(...) (local-variable)',
    ]);
  });

  it('leaves the gap when react is a file of the repo that React’s own types add to', async () => {
    const files = {
      'node_modules/@types/react/index.d.ts': `/// <reference path="more.d.ts" />\n${REACT_TYPES}`,
      'node_modules/@types/react/more.d.ts': "import 'react';\ndeclare module 'react' {}\n",
      'src/shim.ts': lines(
        "import React = require('../node_modules/@types/react/index');",
        '',
        'const own: typeof React = { ...React };',
        '',
        'export default own;',
      ),
      'src/run.ts': setterOf('React.useState(0)', "import React from 'react';"),
    };
    const compilerOptions = { baseUrl: '/head', paths: { react: ['src/shim.ts'] } };

    expect(gapsIn(await edgesOf({ ...addedTo({}, files), compilerOptions }), 'run')).toEqual([
      'set(...) (local-variable)',
    ]);
  });

  it('leaves the gap when React’s types say of useState only that there is one', async () => {
    const types = lines(
      "declare const React: Record<'useState', <S>(initial: S) => [S, (next: S) => void]>;",
      '',
      'export = React;',
    );
    const files = {
      'node_modules/@types/react/index.d.ts': types,
      'src/run.ts': setterOf('React.useState(0)', "import React from 'react';"),
    };

    expect(gapsIn(await edgesOf(addedTo({}, files)), 'run')).toContain('set(...) (local-variable)');
  });

  it('is no gap in a JavaScript file that imports React', async () => {
    const files = { 'src/run.js': setterOf('useState(0)', REACT) };

    expect(gapsIn(await edgesOf(addedTo(PACKAGES, files)), 'run')).toEqual([]);
  });

  it('leaves the gaps of React through require in a JavaScript file', async () => {
    const code = lines(
      "const React = require('react');",
      "const { useState } = require('react');",
      '',
      'function run() {',
      '  const [, setNamed] = useState(0);',
      '  const [, setDotted] = React.useState(0);',
      '  setNamed(1);',
      '  setDotted(1);',
      '}',
    );

    expect(gapsIn(await edgesOf(addedTo(PACKAGES, { 'src/run.js': code })), 'run')).toEqual([
      'setDotted(...) (local-variable)',
      'setNamed(...) (local-variable)',
    ]);
  });

  it('leaves the gap of a prop that has the type of a setter', async () => {
    const code = lines(
      "import type { Dispatch, SetStateAction } from 'react';",
      '',
      'export function run({ set }: { set: Dispatch<SetStateAction<number>> }) {',
      '  set(1);',
      '}',
    );

    expect(gapsIn(await edgesOf(addedTo(PACKAGES, { 'src/run.ts': code })), 'run')).toEqual([
      'set(...) (callback-parameter)',
    ]);
  });

  it('leaves the link to a setter that is declared at the top of a file', async () => {
    const code = lines(
      REACT,
      '',
      'const [top, setTop] = useState(0);',
      '',
      'export function run() {',
      '  setTop(top + 1);',
      '}',
    );
    const edges = await edgesOf(addedTo(PACKAGES, { 'src/run.ts': code }));

    expect(edges.filter(({ from }) => from.qualifiedName === 'run')).toContainEqual({
      resolved: true,
      from: { repoId: 'repo', filePath: 'src/run.ts', qualifiedName: 'run' },
      to: { repoId: 'repo', filePath: 'src/run.ts', qualifiedName: '<module>' },
      kind: 'call',
    });
  });

  it('leaves no gap for a prop that is passed to it, as for any call into a package', async () => {
    const code = lines(
      REACT,
      '',
      'export function run({ next }: { next: (count: number) => number }) {',
      '  const [, set] = useState(0);',
      '  set(next);',
      '  [1].map(next);',
      '}',
    );
    const edges = await edgesOf(addedTo(PACKAGES, { 'src/run.ts': code }));

    expect(edges.filter(({ from }) => from.qualifiedName === 'run')).toEqual([]);
  });

  it('goes by the same rule for removed code', async () => {
    const code = lines(
      REACT,
      '',
      'export function run(done: () => void) {',
      '  const [, set] = useState(0);',
      '  set(1);',
      '  done();',
      '}',
    );
    const edges = await edgesOf({ base: { ...PACKAGES, 'src/run.ts': code }, head: PACKAGES });

    expect(gapsIn(edges, 'run')).toEqual(['done(...) (callback-parameter)']);
  });
});
